import { getAllProfiles, getStats } from '../services/profile.service.mjs';

export async function showDashboard(req, res) {
  const profiles = await getAllProfiles();
  const stats    = await getStats();
  const groups   = [...new Set(profiles.map(p => p.group))];
  res.render('dashboard/index', { profiles, stats, groups, layout: "layouts/dashboard" });
}
