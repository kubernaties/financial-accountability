// Non-Destructive Union Merge for GitHub Repo Database (Preserves Remote SHA & Existing Entries)
export function unionById(remoteArr = [], localArr = []) { const m = new Map(remoteArr.map(x => [x.id, x])); localArr.forEach(x => { if (!m.has(x.id)) m.set(x.id, x); }); return Array.from(m.values()); }
