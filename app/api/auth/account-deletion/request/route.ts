import { z } from "zod";
import { createPostHandler, type ApiHandlerContext } from "@/lib/api-handler";
import { successResponse, errorResponse, createApiError, ErrorCode } from "@/lib/api-errors";
import { reauth } from "@/lib/reauth";
import { db } from "@/lib/db";

const requestAccountDeletionSchema = z.object({
  // Required for password accounts (checked in the handler); Google-only accounts have none.
  currentPassword: z.string().max(200).optional(),
  reason: z.string().optional(),
});

type AccountDeletionRequestBody = z.infer<typeof requestAccountDeletionSchema>;

export const POST = createPostHandler<AccountDeletionRequestBody>(
  async (ctx: ApiHandlerContext, body?: AccountDeletionRequestBody) => {
    const currentPassword = body?.currentPassword || "";
    const reason = body?.reason;

    try {
      // Re-authentication (adviser review Round 2, F1). The wrapper already
      // requires a sign-in within the last 30 minutes (requireRecentAuthMinutes).
      // Accounts with a password must also confirm it; it is checked against
      // Supabase Auth, never the legacy profile password_hash placeholder.
      // Google-only accounts have no password: their recent sign-in is the check.
      const { hasPassword, email: authEmail } = await reauth.hasPasswordIdentity(ctx.user!.id);
      if (hasPassword) {
        if (!currentPassword) {
          return errorResponse(createApiError(ErrorCode.BAD_REQUEST, "Current password is required"), ctx.requestId);
        }
        const isValidPassword = await reauth.verifyPassword(authEmail ?? ctx.user!.email ?? "", currentPassword);
        if (!isValidPassword) {
          return errorResponse(
            createApiError(ErrorCode.BAD_REQUEST, "Current password is incorrect"),
            ctx.requestId
          );
        }
      }

      // Check for existing pending deletion request
      const { data: existing } = await db
        .from("account_deletion_requests")
        .select("id, delete_after")
        .eq("role", ctx.user!.role)
        .eq("user_id", ctx.user!.id)
        .eq("status", "pending")
        .single();

      if (existing) {
        return errorResponse(
          createApiError(
            ErrorCode.CONFLICT,
            "Account deletion is already scheduled",
            "You have already requested to delete this account.",
            { deleteAfter: existing.delete_after }
          ),
          ctx.requestId
        );
      }

      // Create deletion request (7-day grace period)
      const deleteAfter = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      const { data: created, error: insertError } = await db
        .from("account_deletion_requests")
        .insert({
          role: ctx.user!.role,
          user_id: ctx.user!.id,
          email: ctx.user!.email!,
          status: "pending",
          reason: reason?.trim() || null,
          requested_at: new Date().toISOString(),
          delete_after: deleteAfter.toISOString(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (insertError || !created) {
        return errorResponse(
          createApiError(ErrorCode.INTERNAL_ERROR, "Failed to schedule deletion"),
          ctx.requestId
        );
      }

      return successResponse(
        {
          message: "Account deletion scheduled. You can cancel before the deadline.",
          deletionRequest: { id: created.id, deleteAfter: created.delete_after },
        },
        ctx.requestId
      );
    } catch (error) {
      if (error instanceof z.ZodError) {
        return errorResponse(
          createApiError(ErrorCode.BAD_REQUEST, error.errors[0]?.message || "Invalid request"),
          ctx.requestId
        );
      }
      return errorResponse(
        createApiError(ErrorCode.INTERNAL_ERROR, "Failed to schedule account deletion"),
        ctx.requestId
      );
    }
  },
  {
    bodySchema: requestAccountDeletionSchema,
    requireAuth: true,
    requireRecentAuthMinutes: 30,
    rateLimitMaxRequests: 6,
  }
);