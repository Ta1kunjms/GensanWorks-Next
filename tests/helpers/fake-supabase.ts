// In-memory stand-in for the subset of the supabase-js query builder that the
// matching and profile routes use. Synthetic data only; no network access.
//
// Semantics follow PostgREST closely enough for filter tests:
//   eq / neq / in / is / not(col,'is',null) / gt / gte / lt / lte / ilike
//   or("a.ilike.%x%,b.eq.y")  (one level, no nested and()/or())
//   order / limit / single / maybeSingle / select(..., { count, head })
// NULL handling matches SQL: neq/eq/ilike never match a NULL column.
// Embedded resources in select() are ignored: rows are returned whole, so a
// test that needs a nested object puts it on the row itself.

export type Row = Record<string, any>;
export type Tables = Record<string, Row[]>;

type Filter = (row: Row) => boolean;

function likeToRegex(pattern: string): RegExp {
  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".");
  return new RegExp(`^${escaped}$`, "is");
}

function parseOrClause(clause: string): Filter {
  const [col, op, ...rest] = clause.split(".");
  const value = rest.join(".");
  switch (op) {
    case "ilike":
      return (r) => typeof r[col] === "string" && likeToRegex(value).test(r[col]);
    case "eq":
      return (r) => r[col] != null && String(r[col]) === value;
    case "neq":
      return (r) => r[col] != null && String(r[col]) !== value;
    case "is":
      return (r) => (value === "null" ? r[col] == null : String(r[col]) === value);
    default:
      throw new Error(`fake-supabase: unsupported or() operator ${op}`);
  }
}

export type MutationLog = { table: string; op: "update" | "insert" | "upsert" | "delete"; values?: Row; filters: number }[];

export interface FakeOptions {
  /** Columns that do not exist yet (e.g. before a migration). Selecting or writing them returns error 42703. */
  missingColumns?: Record<string, string[]>;
  rpc?: Record<string, (args: any) => { data: any; error: any }>;
  /** Unique keys to enforce on insert (like a UNIQUE constraint / partial unique index): returns error 23505. */
  unique?: Record<string, Array<{ columns: string[]; where?: (row: Row) => boolean }>>;
}

let idSeq = 900000;

export function createFakeSupabase(tables: Tables, options: FakeOptions = {}) {
  const mutations: MutationLog = [];
  const queries: { table: string; select: string }[] = [];

  function missingIn(table: string, text: string): string | null {
    for (const col of options.missingColumns?.[table] ?? []) {
      if (new RegExp(`\\b${col}\\b`).test(text)) return col;
    }
    return null;
  }

  function from(table: string) {
    const filters: Filter[] = [];
    let selectText = "*";
    let countMode = false;
    let head = false;
    let order: { col: string; asc: boolean } | null = null;
    let limitN: number | null = null;
    let mode: "many" | "single" | "maybeSingle" = "many";
    let mutation: { op: "update" | "insert" | "upsert" | "delete"; values?: Row | Row[] } | null = null;

    const builder: any = {
      select(cols = "*", opts?: { count?: string; head?: boolean }) {
        selectText = cols;
        countMode = Boolean(opts?.count);
        head = Boolean(opts?.head);
        queries.push({ table, select: cols });
        return builder;
      },
      eq(col: string, val: any) { filters.push((r) => r[col] != null && r[col] === val); return builder; },
      neq(col: string, val: any) { filters.push((r) => r[col] != null && r[col] !== val); return builder; },
      in(col: string, vals: any[]) { filters.push((r) => vals.includes(r[col])); return builder; },
      is(col: string, val: any) { filters.push((r) => (val === null ? r[col] == null : r[col] === val)); return builder; },
      not(col: string, op: string, val: any) {
        if (op === "is" && val === null) { filters.push((r) => r[col] != null); return builder; }
        if (op === "like" || op === "ilike") {
          const re = likeToRegex(String(val));
          // SQL: NOT LIKE is false for NULL; case-sensitive LIKE approximated by the same matcher.
          filters.push((r) => typeof r[col] === "string" && !re.test(r[col]));
          return builder;
        }
        throw new Error("fake-supabase: unsupported not() operator " + op);
      },
      gt(col: string, v: any) { filters.push((r) => r[col] != null && r[col] > v); return builder; },
      gte(col: string, v: any) { filters.push((r) => r[col] != null && r[col] >= v); return builder; },
      lt(col: string, v: any) { filters.push((r) => r[col] != null && r[col] < v); return builder; },
      lte(col: string, v: any) { filters.push((r) => r[col] != null && r[col] <= v); return builder; },
      ilike(col: string, pattern: string) { filters.push((r) => typeof r[col] === "string" && likeToRegex(pattern).test(r[col])); return builder; },
      or(expr: string) {
        const parts = expr.split(",").filter(Boolean).map(parseOrClause);
        filters.push((r) => parts.some((p) => p(r)));
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) { order = { col, asc: opts?.ascending !== false }; return builder; },
      limit(n: number) { limitN = n; return builder; },
      range(a: number, b: number) { limitN = b - a + 1; return builder; },
      single() { mode = "single"; return builder; },
      maybeSingle() { mode = "maybeSingle"; return builder; },
      update(values: Row) { mutation = { op: "update", values }; return builder; },
      insert(values: Row | Row[]) { mutation = { op: "insert", values }; return builder; },
      upsert(values: Row | Row[]) { mutation = { op: "upsert", values }; return builder; },
      delete() { mutation = { op: "delete" }; return builder; },
      then(resolve: (v: any) => any, reject?: (e: any) => any) {
        try {
          return Promise.resolve(execute()).then(resolve, reject);
        } catch (e) {
          return reject ? reject(e) : Promise.reject(e);
        }
      },
    };

    function execute() {
      const rows = (tables[table] ??= []);
      if (mutation) {
        const values = mutation.values;
        const text = values ? JSON.stringify(Object.keys(Array.isArray(values) ? values[0] ?? {} : values)) : "";
        const missing = values ? missingIn(table, text) : null;
        if (missing) return { data: null, error: { code: "42703", message: `column "${missing}" does not exist` } };
        mutations.push({ table, op: mutation.op, values: Array.isArray(values) ? values[0] : values, filters: filters.length });
        if (mutation.op === "update") {
          const hit = rows.filter((r) => filters.every((f) => f(r)));
          hit.forEach((r) => Object.assign(r, values));
          return finish(hit);
        }
        if (mutation.op === "delete") {
          const keep = rows.filter((r) => !filters.every((f) => f(r)));
          const removed = rows.filter((r) => filters.every((f) => f(r)));
          tables[table] = keep;
          return finish(removed);
        }
        const list = Array.isArray(values) ? values : [values as Row];
        for (const v of list) {
          for (const key of options.unique?.[table] ?? []) {
            if (key.where && !key.where(v)) continue;
            const clash = rows.some((r) => (!key.where || key.where(r)) && key.columns.every((c) => r[c] != null && r[c] === v[c]));
            if (clash) return { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint (" + key.columns.join(", ") + ")" } };
          }
        }
        // Like Postgres defaults: give inserted rows an id when none is supplied.
        const inserted = list.map((v) => ({ id: v.id ?? `00000000-0000-4000-8000-${String(++idSeq).padStart(12, "0")}`, ...v }));
        inserted.forEach((v) => rows.push({ ...v }));
        return finish(inserted);
      }
      const missing = missingIn(table, selectText);
      if (missing) return { data: null, error: { code: "42703", message: `column ${table}.${missing} does not exist` }, count: null };
      let result = rows.filter((r) => filters.every((f) => f(r)));
      if (order) {
        const { col, asc } = order;
        result = [...result].sort((a, b) => (a[col] === b[col] ? 0 : (a[col] > b[col] ? 1 : -1) * (asc ? 1 : -1)));
      }
      const count = result.length;
      if (limitN != null) result = result.slice(0, limitN);
      if (head) return { data: null, error: null, count };
      return finish(result, countMode ? count : null);
    }

    function finish(result: Row[], count: number | null = null) {
      if (mode === "single") {
        if (result.length !== 1) return { data: null, error: { code: "PGRST116", message: "not exactly one row" }, count };
        return { data: { ...result[0] }, error: null, count };
      }
      if (mode === "maybeSingle") return { data: result[0] ? { ...result[0] } : null, error: null, count };
      return { data: result.map((r) => ({ ...r })), error: null, count };
    }

    return builder;
  }

  async function rpc(name: string, args: any) {
    const fn = options.rpc?.[name];
    if (!fn) return { data: null, error: { code: "PGRST202", message: `function ${name} not found` } };
    return fn(args);
  }

  return { from, rpc, mutations, queries, tables };
}

/**
 * Fake Storage: files[bucket] is a list of full object paths. list(prefix)
 * returns direct children (folders without an id, files with one), like the
 * real client; remove(paths) deletes them. Installs as an own property that
 * shadows supabase-js's `storage` getter; returns a restore function.
 */
export function installStorageFake(target: any, files: Record<string, string[]>): () => void {
  const storage = {
    from(bucket: string) {
      return {
        async list(prefix: string) {
          const seen = new Map<string, { name: string; id: string | null }>();
          for (const p of files[bucket] ?? []) {
            if (!p.startsWith(`${prefix}/`)) continue;
            const rest = p.slice(prefix.length + 1);
            const [head, ...tail] = rest.split("/");
            seen.set(head, { name: head, id: tail.length ? null : `obj-${p}` });
          }
          return { data: [...seen.values()], error: null };
        },
        async remove(paths: string[]) {
          files[bucket] = (files[bucket] ?? []).filter((p) => !paths.includes(p));
          return { data: paths.map((name) => ({ name })), error: null };
        },
      };
    },
  };
  Object.defineProperty(target, "storage", { value: storage, configurable: true, writable: true });
  return () => { delete target.storage; };
}

/** Fake auth.admin getUserById / updateUserById over an in-memory user map. */
export function installAuthAdminFake(target: any, users: Record<string, any>): () => void {
  const admin = target.auth.admin;
  const orig = { getUserById: admin.getUserById, updateUserById: admin.updateUserById };
  admin.getUserById = async (id: string) => (users[id] ? { data: { user: users[id] }, error: null } : { data: { user: null }, error: { message: "not found" } });
  admin.updateUserById = async (id: string, attrs: any) => {
    if (!users[id]) return { data: { user: null }, error: { message: "not found" } };
    users[id] = { ...users[id], ...attrs, user_metadata: { ...(users[id].user_metadata ?? {}), ...(attrs.user_metadata ?? {}) } };
    return { data: { user: users[id] }, error: null };
  };
  return () => { admin.getUserById = orig.getUserById; admin.updateUserById = orig.updateUserById; };
}

/** Patches supabaseAdmin.from/rpc in place; returns a restore function. */
export function installFake(target: any, fake: ReturnType<typeof createFakeSupabase>): () => void {
  const origFrom = target.from;
  const origRpc = target.rpc;
  target.from = fake.from;
  target.rpc = fake.rpc;
  return () => {
    target.from = origFrom;
    target.rpc = origRpc;
  };
}
