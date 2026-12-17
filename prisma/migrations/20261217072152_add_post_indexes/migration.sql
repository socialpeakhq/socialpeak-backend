-- CreateIndex
CREATE INDEX "Post_workspace_id_status_scheduled_at_idx" ON "Post"("workspace_id", "status", "scheduled_at");

-- CreateIndex
CREATE INDEX "Post_status_scheduled_at_idx" ON "Post"("status", "scheduled_at");

