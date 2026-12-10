import Fastify, { FastifyInstance } from 'fastify';
import { makeSeed } from './config';
import { closesAt, iso, periodFor, phaseAt, TournamentKind } from './period';

export interface AppOptions {
  seedSecret: string;
  monthlyLeaderboards: Record<string, string>;
  clock?: () => number;
  logger?: boolean;
}

const KINDS: TournamentKind[] = ['daily', 'weekly', 'monthly'];

export function buildApp(opts: AppOptions): FastifyInstance {
  const clock = opts.clock ?? Date.now;
  const app = Fastify({ logger: opts.logger ?? false });

  app.addHook('onSend', async (_req, reply, payload) => {
    reply.header('Access-Control-Allow-Origin', '*');
    reply.header('Access-Control-Allow-Methods', 'GET, OPTIONS');
    return payload;
  });

  app.options('/*', async (_req, reply) => reply.code(204).send());

  app.get('/health', async () => ({ ok: true }));

  app.get('/v1/tournaments', async (_req, reply) => {
    const now = clock();
    const tournaments: Record<string, unknown> = {};
    for (const kind of KINDS) {
      const p = periodFor(kind, now);
      tournaments[kind] = {
        period_id: p.period_id,
        starts_at: p.starts_at,
        ends_at: p.ends_at,
        seed: makeSeed(opts.seedSecret, kind, p.period_id),
        leaderboard_id: kind === 'monthly' ? opts.monthlyLeaderboards[p.period_id] ?? null : null,
        closes_at: closesAt(p),
        phase: phaseAt(p, now),
      };
    }
    reply.header('Cache-Control', 'no-store');
    return { server_time: iso(now), tournaments };
  });

  app.setNotFoundHandler((_req, reply) => {
    reply.code(404).send({ error: 'not_found' });
  });

  return app;
}
