/** The services whose live times come from the MTA. Saved slides do not always name the agency. */
const MTA_SERVICES = new Set([
  '4ba6280d-346d-4584-a4d1-ed3a1e80b4d3', // Subway
  'b45c3b5d-1c39-4c23-b1d5-78335431665a', // Subway
  'f0c5716a-051a-4e89-9e77-99b362624a68', // Subway
  'b7031380-f9b1-4216-9248-cc28dfd63228', // Long Island Rail Road
  '190c74de-733a-45c1-8452-47568551105c', // Long Island Rail Road
  '5e3e738a-1c64-469b-980b-226693a8b4b7', // Metro-North Railroad
  '11e3c837-7977-4144-b897-41e97424213d', // Brooklyn buses
  'd9620573-03b1-4778-a25e-38fde6283b56', // Bronx buses
  '028904b7-5353-43ce-9a84-2d525a7ee0e9', // Manhattan buses
  'b81cde25-dfce-4903-85f8-51000632b800', // Queens buses
  '9c56e3e5-3392-493a-861f-170f865f606a', // Staten Island buses
  '06f65830-4e0d-4f11-85b3-3a6f3a7d7b32', // MTA Bus Company
]);

/** Whether any of the rows on a slide has a live time from the MTA. */
export function hasLiveMtaTime(rows: Array<{ isRealtime?: boolean; _sourceService?: string }>): boolean {
  return rows.some((row) => row.isRealtime === true && MTA_SERVICES.has(row._sourceService ?? ''));
}
