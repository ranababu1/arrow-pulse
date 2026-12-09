import { buildApp } from './app';
import { assertSeedSecret, parseMonthlyLeaderboards } from './config';

let secret: string;
try {
  secret = assertSeedSecret(process.env.SEED_SECRET);
} catch (e) {
  console.error(`Fatal: ${(e as Error).message}`);
  process.exit(1);
}

const app = buildApp({
  seedSecret: secret,
  monthlyLeaderboards: parseMonthlyLeaderboards(process.env.MONTHLY_LEADERBOARDS, (m) => console.warn(`Warning: ${m}`)),
  logger: true,
});

const port = Number(process.env.PORT) || 3000;
app.listen({ port, host: '0.0.0.0' }).catch((err) => {
  console.error(err);
  process.exit(1);
});
