-- AlterTable
ALTER TABLE "SampleDistribution" ADD COLUMN     "doctorName" TEXT,
ADD COLUMN     "signedSlipPhoto" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "hqLat" DOUBLE PRECISION,
ADD COLUMN     "hqLng" DOUBLE PRECISION,
ADD COLUMN     "hqRadiusKm" DOUBLE PRECISION;
