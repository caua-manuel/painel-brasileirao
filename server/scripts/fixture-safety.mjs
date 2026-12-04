const credentialNames = new Set([
  'authorization', 'proxyauthorization', 'cookie', 'setcookie', 'xauthtoken', 'xauthenticatedclient',
  'xapisportskey', 'xapikey', 'xrapidapikey', 'xrapidapihost', 'apitoken', 'apikey', 'authtoken',
  'footballdatatoken', 'apifootballkey', 'apifootballtoken', 'token', 'accesstoken',
  'refreshtoken', 'clientsecret', 'password', 'wifipassword', 'secret',
]);

const credentialPattern = /[0-9a-f]{32}|\b(?:gh[pousr]_|github_pat_|AKIA|ASIA)[a-z0-9_]{16,}|\b(?:bearer|basic)\s+[a-z0-9+/_.~=-]+|\beyJ[a-z0-9_-]+\.[a-z0-9_-]+\.[a-z0-9_-]+|-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/i;
const credentialAssignment = /(?:^|[\s?&,;"'({])(?:x[-_])?(?:auth(?:orization|[-_]token)|proxy[-_]authorization|api[-_]?key|apisports[-_]key|rapidapi[-_]key|(?:access[-_]?)?token|football[-_]data[-_]token|api[-_]football[-_](?:key|token)|password|client[-_]secret|(?:set[-_])?cookie)["']?\s*[:=]/i;

export class UnsafeFixtureError extends Error {
  constructor() {
    super('Possível credencial ou cabeçalho de autenticação nos dados.');
  }
}

export function assertSafeFixture(value, secrets = []) {
  if (typeof value === 'string') {
    const name = value.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (credentialNames.has(name) || credentialPattern.test(value) || credentialAssignment.test(value) ||
        secrets.some(secret => secret && value.includes(secret))) {
      throw new UnsafeFixtureError();
    }
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      assertSafeFixture(key, secrets);
      assertSafeFixture(child, secrets);
    }
  }
}
