import "dotenv/config";
import dns from "node:dns";
import net from "node:net";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";

// Same network fixes as main.ts. They avoid the Neon timeout from Nairobi.
dns.setDefaultResultOrder("ipv4first");
net.setDefaultAutoSelectFamily(false);

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const SPACES = [
  { name: "Room A", seats: 4 },
  { name: "Room B", seats: 6 },
  { name: "Quiet Pod", seats: 1 },
  { name: "Group Study Hall", seats: 12 },
];

async function main() {
  for (const space of SPACES) {
    await prisma.space.upsert({
      where: { name: space.name },
      update: { seats: space.seats },
      create: space,
    });
  }
  console.log(`Seeded ${SPACES.length} spaces`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
