/*
  Warnings:

  - A unique constraint covering the columns `[return_id,direction]` on the table `shipments` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "ShipmentDirection" AS ENUM ('delivery', 'return_pickup', 'return_to_shop', 'return_to_buyer');

-- CreateEnum
CREATE TYPE "ReturnHandoverMethod" AS ENUM ('drop_off', 'carrier_pickup');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "OrderReturnStatus" ADD VALUE 'in_transit';
ALTER TYPE "OrderReturnStatus" ADD VALUE 'received';
ALTER TYPE "OrderReturnStatus" ADD VALUE 'cancelled';

-- AlterTable
ALTER TABLE "order_returns" ADD COLUMN     "cancelled_at" TIMESTAMPTZ(3),
ADD COLUMN     "handed_over_at" TIMESTAMPTZ(3),
ADD COLUMN     "handover_due_at" TIMESTAMPTZ(3),
ADD COLUMN     "handover_method" "ReturnHandoverMethod",
ADD COLUMN     "inspected_at" TIMESTAMPTZ(3),
ADD COLUMN     "received_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "shipments" ADD COLUMN     "direction" "ShipmentDirection" NOT NULL DEFAULT 'delivery',
ADD COLUMN     "return_id" BIGINT;

-- CreateIndex
CREATE INDEX "order_returns_status_handover_due_at_id_idx" ON "order_returns"("status", "handover_due_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "shipments_return_id_direction_key" ON "shipments"("return_id", "direction");

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "order_returns"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
