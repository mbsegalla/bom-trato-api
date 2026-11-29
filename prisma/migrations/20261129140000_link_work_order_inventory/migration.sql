ALTER TABLE "InventoryMovement" ADD COLUMN "workOrderId" UUID;
CREATE INDEX "InventoryMovement_workOrderId_idx" ON "InventoryMovement"("workOrderId");
