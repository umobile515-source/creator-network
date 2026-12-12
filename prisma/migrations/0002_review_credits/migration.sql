-- Give-to-get review credits
ALTER TABLE "User" ADD COLUMN "reviewCredits" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Assignment" ADD COLUMN "creditUsed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Feedback" ADD COLUMN "creditEarned" BOOLEAN NOT NULL DEFAULT false;
