-- CreateIndex
CREATE INDEX "SampleDistribution_userId_distributedAt_idx" ON "SampleDistribution"("userId", "distributedAt");

-- CreateIndex
CREATE INDEX "SampleDistribution_sampleIssueId_idx" ON "SampleDistribution"("sampleIssueId");

-- CreateIndex
CREATE INDEX "Visit_jointWithUserId_jointWorkApproved_idx" ON "Visit"("jointWithUserId", "jointWorkApproved");
