-- CreateTable
CREATE TABLE "ErrorLog" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "requestId" TEXT,
    "userId" TEXT,
    "method" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "status" INTEGER NOT NULL,
    "message" TEXT NOT NULL,
    "stack" TEXT,
    "ip" TEXT,
    "userAgent" TEXT,

    CONSTRAINT "ErrorLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SlowQueryLog" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "durationMs" INTEGER NOT NULL,
    "query" TEXT NOT NULL,
    "params" TEXT,

    CONSTRAINT "SlowQueryLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ErrorLog_at_idx" ON "ErrorLog"("at");

-- CreateIndex
CREATE INDEX "ErrorLog_path_at_idx" ON "ErrorLog"("path", "at");

-- CreateIndex
CREATE INDEX "SlowQueryLog_at_idx" ON "SlowQueryLog"("at");

-- CreateIndex
CREATE INDEX "SlowQueryLog_durationMs_idx" ON "SlowQueryLog"("durationMs");
