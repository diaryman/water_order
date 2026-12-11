CREATE TABLE "PolicyVersion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "kind" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "isCurrent" BOOLEAN NOT NULL DEFAULT 0,
    "requiresReconsent" BOOLEAN NOT NULL DEFAULT 0,
    "publishedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "publishedById" INTEGER,
    CONSTRAINT "PolicyVersion_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "Admin" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PolicyVersion_kind_version_key" ON "PolicyVersion"("kind", "version");
CREATE INDEX "PolicyVersion_kind_isCurrent_idx" ON "PolicyVersion"("kind", "isCurrent");

CREATE TABLE "CookieConsent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "consentId" TEXT NOT NULL,
    "memberId" INTEGER,
    "policyVersionId" INTEGER NOT NULL,
    "decision" TEXT NOT NULL,
    "functional" BOOLEAN NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CookieConsent_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "CookieConsent_policyVersionId_fkey" FOREIGN KEY ("policyVersionId") REFERENCES "PolicyVersion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "CookieConsent_consentId_createdAt_idx" ON "CookieConsent"("consentId", "createdAt");
CREATE INDEX "CookieConsent_memberId_createdAt_idx" ON "CookieConsent"("memberId", "createdAt");
CREATE INDEX "CookieConsent_policyVersionId_createdAt_idx" ON "CookieConsent"("policyVersionId", "createdAt");
