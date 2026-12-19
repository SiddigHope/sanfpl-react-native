const { getDefaultConfig } = require('expo/metro-config');

const FPL_UPSTREAM_BASE = 'https://fantasy.premierleague.com/api';
const PROXY_PREFIX = '/fpl-api';

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

config.server = {
  ...config.server,
  enhanceMiddleware: (metroMiddleware, metroServer) => {
    return async (req, res, next) => {
      if (req.url && req.url.startsWith(PROXY_PREFIX)) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }

        const rawSuffix = req.url.slice(PROXY_PREFIX.length);
        const normalizedPath = rawSuffix.startsWith('/') ? rawSuffix : `/${rawSuffix}`;
        const upstreamUrl = `${FPL_UPSTREAM_BASE}${normalizedPath}`;

        try {
          const upstreamResponse = await fetch(upstreamUrl, {
            method: 'GET',
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; SanFPL/1.0)',
              Accept: 'application/json',
            },
          });

          const contentType =
            upstreamResponse.headers.get('content-type') || 'application/json; charset=utf-8';
          const bodyBuffer = Buffer.from(await upstreamResponse.arrayBuffer());

          res.statusCode = upstreamResponse.status;
          res.setHeader('Content-Type', contentType);
          res.setHeader('Cache-Control', 'no-cache');
          res.end(bodyBuffer);
        } catch (error) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              error: 'Failed to proxy request to FPL API',
              details: error instanceof Error ? error.message : String(error),
            })
          );
        }
        return;
      }

      return metroMiddleware(req, res, next);
    };
  },
};

module.exports = config;
