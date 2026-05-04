const presenceText = { 0: 'Offline', 1: 'Online', 2: 'In Game', 3: 'In Studio' };

function cleanString(v, max = 400) {
  return String(v || '').trim().slice(0, max);
}
function validUsername(username) {
  return /^[A-Za-z0-9_]{3,20}$/.test(username);
}
async function robloxPost(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.errors?.[0]?.message || `Roblox API error: ${res.status}`);
  return data;
}
async function robloxGet(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.errors?.[0]?.message || `Roblox API error: ${res.status}`);
  return data;
}
async function getUserByUsername(username) {
  const data = await robloxPost('https://users.roblox.com/v1/usernames/users', {
    usernames: [username],
    excludeBannedUsers: true
  });
  return data?.data?.[0] || null;
}
async function getGameInfo(universeId) {
  if (!universeId) return null;
  try {
    const data = await robloxGet(`https://games.roblox.com/v1/games?universeIds=${encodeURIComponent(universeId)}`);
    return data?.data?.[0] || null;
  } catch {
    return null;
  }
}
async function getAvatar(userId) {
  try {
    const data = await robloxGet(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${userId}&size=150x150&format=Png&isCircular=true`);
    return data?.data?.[0]?.imageUrl || '';
  } catch {
    return '';
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const username = cleanString(req.query.username, 24);
    if (!validUsername(username)) {
      return res.status(400).json({ error: 'Enter a valid Roblox username: 3–20 letters, numbers, or underscores.' });
    }

    const user = await getUserByUsername(username);
    if (!user?.id) return res.status(404).json({ error: 'Roblox username not found.' });

    const [presence, profile, avatarUrl] = await Promise.all([
      robloxPost('https://presence.roblox.com/v1/presence/users', { userIds: [user.id] }),
      robloxGet(`https://users.roblox.com/v1/users/${user.id}`),
      getAvatar(user.id)
    ]);

    const p = presence?.userPresences?.[0] || {};
    const gameInfo = await getGameInfo(p.universeId);

    return res.status(200).json({
      userId: user.id,
      username: profile?.name || user.name || username,
      displayName: profile?.displayName || user.displayName || '',
      avatarUrl,
      status: presenceText[p.userPresenceType] || 'Unknown',
      presenceType: Number.isInteger(p.userPresenceType) ? p.userPresenceType : null,
      lastLocation: p.lastLocation || '',
      lastOnline: p.lastOnline || null,
      placeId: p.placeId || null,
      rootPlaceId: p.rootPlaceId || null,
      universeId: p.universeId || null,
      gameId: p.gameId || null,
      gameName: gameInfo?.name || p.lastLocation || '',
      playingCount: Number.isFinite(gameInfo?.playing) ? gameInfo.playing : null,
      visits: Number.isFinite(gameInfo?.visits) ? gameInfo.visits : null,
      checkedAt: new Date().toISOString(),
      lobbyPlayers: null,
      lobbyPlayersLabel: 'Not available from Roblox official/public APIs',
      sourceNote: 'Real Roblox API data only. No fake lobby names, no password, no cookies, no private player list.',
      hostingNote: 'On Vercel free, history is saved in your browser localStorage. It does not run background 24/7 while nobody opens the site.'
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Request failed' });
  }
};
