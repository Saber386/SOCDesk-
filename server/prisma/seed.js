import "dotenv/config";
import { readFile } from "node:fs/promises";

import { prisma } from "../src/lib/prisma.js";

// Loads MITRE ATT&CK reference data. Safe to run more than once.
const techniques = JSON.parse(
  await readFile(new URL("./data/mitre-techniques.json", import.meta.url), "utf8")
);

try {
  const { count } = await prisma.mitreTechnique.createMany({
    data: techniques,
    skipDuplicates: true,
  });
  console.log(`Seeded ${count} new MITRE techniques (${techniques.length} in file).`);
} finally {
  await prisma.$disconnect();
}
