// Time zones from a member's profile place, copied from the prototype (US_STATE_ZONES, REGION_ZONES,
// COUNTRY_ZONES, TIME_ZONE_CHOICES). Messages show times from the profile, never the phone, so travelling doesn't show.

export const US_STATE_ZONES = {
  AL:"America/Chicago", AK:"America/Anchorage", AZ:"America/Phoenix", AR:"America/Chicago", CA:"America/Los_Angeles",
  CO:"America/Denver", CT:"America/New_York", DE:"America/New_York", DC:"America/New_York", FL:"America/New_York",
  GA:"America/New_York", HI:"Pacific/Honolulu", ID:"America/Boise", IL:"America/Chicago", IN:"America/Indiana/Indianapolis",
  IA:"America/Chicago", KS:"America/Chicago", KY:"America/New_York", LA:"America/Chicago", ME:"America/New_York",
  MD:"America/New_York", MA:"America/New_York", MI:"America/Detroit", MN:"America/Chicago", MS:"America/Chicago",
  MO:"America/Chicago", MT:"America/Denver", NE:"America/Chicago", NV:"America/Los_Angeles", NH:"America/New_York",
  NJ:"America/New_York", NM:"America/Denver", NY:"America/New_York", NC:"America/New_York", ND:"America/Chicago",
  OH:"America/New_York", OK:"America/Chicago", OR:"America/Los_Angeles", PA:"America/New_York", RI:"America/New_York",
  SC:"America/New_York", SD:"America/Chicago", TN:"America/Chicago", TX:"America/Chicago", UT:"America/Denver",
  VT:"America/New_York", VA:"America/New_York", WA:"America/Los_Angeles", WV:"America/New_York", WI:"America/Chicago",
  WY:"America/Denver", PR:"America/Puerto_Rico", GU:"Pacific/Guam", VI:"America/St_Thomas", AS:"Pacific/Pago_Pago",
  MP:"Pacific/Saipan",
};

export const REGION_ZONES = {
  CA:{AB:"America/Edmonton", BC:"America/Vancouver", MB:"America/Winnipeg", NB:"America/Moncton", NL:"America/St_Johns",
      NS:"America/Halifax", NT:"America/Yellowknife", NU:"America/Iqaluit", ON:"America/Toronto", PE:"America/Halifax",
      QC:"America/Toronto", SK:"America/Regina", YT:"America/Whitehorse"},
  AU:{NSW:"Australia/Sydney", QLD:"Australia/Brisbane", SA:"Australia/Adelaide", TAS:"Australia/Hobart",
      VIC:"Australia/Melbourne", WA:"Australia/Perth", ACT:"Australia/Sydney", NT:"Australia/Darwin"},
};

export const COUNTRY_ZONES = {   // one zone per country (its most populous), used when there's no region rule
  US:"America/New_York", CA:"America/Toronto", GB:"Europe/London", AU:"Australia/Sydney", NG:"Africa/Lagos",
  IN:"Asia/Kolkata", PH:"Asia/Manila", MX:"America/Mexico_City", ZA:"Africa/Johannesburg", KE:"Africa/Nairobi",
  GH:"Africa/Accra", BR:"America/Sao_Paulo", DE:"Europe/Berlin", FR:"Europe/Paris", ES:"Europe/Madrid",
  IT:"Europe/Rome", NL:"Europe/Amsterdam", IE:"Europe/Dublin", NZ:"Pacific/Auckland", JM:"America/Jamaica",
  TT:"America/Port_of_Spain", SG:"Asia/Singapore", MY:"Asia/Kuala_Lumpur", ID:"Asia/Jakarta", KR:"Asia/Seoul",
  JP:"Asia/Tokyo", CN:"Asia/Shanghai", ET:"Africa/Addis_Ababa", UG:"Africa/Kampala", TZ:"Africa/Dar_es_Salaam",
  ZW:"Africa/Harare", ZM:"Africa/Lusaka", RW:"Africa/Kigali", CM:"Africa/Douala", CO:"America/Bogota",
  AR:"America/Argentina/Buenos_Aires", PE:"America/Lima", CL:"America/Santiago", EC:"America/Guayaquil",
  VE:"America/Caracas", PR:"America/Puerto_Rico", DO:"America/Santo_Domingo", HT:"America/Port-au-Prince",
  EG:"Africa/Cairo", SE:"Europe/Stockholm", NO:"Europe/Oslo", DK:"Europe/Copenhagen", FI:"Europe/Helsinki",
  PL:"Europe/Warsaw", PT:"Europe/Lisbon", CH:"Europe/Zurich", AT:"Europe/Vienna", BE:"Europe/Brussels",
  GR:"Europe/Athens", IL:"Asia/Jerusalem", AE:"Asia/Dubai", SA:"Asia/Riyadh", PK:"Asia/Karachi", BD:"Asia/Dhaka",
  LK:"Asia/Colombo", VN:"Asia/Ho_Chi_Minh", TH:"Asia/Bangkok", FJ:"Pacific/Fiji", PG:"Pacific/Port_Moresby",
};

export const MULTI_ZONE_COUNTRIES = new Set(["US","CA","AU","BR","MX","ID"]);

export const TIME_ZONE_CHOICES = [
  "Pacific/Honolulu","America/Anchorage","America/Los_Angeles","America/Phoenix","America/Denver","America/Chicago",
  "America/New_York","America/Halifax","America/St_Johns","America/Puerto_Rico","America/Mexico_City","America/Bogota",
  "America/Lima","America/Sao_Paulo","America/Argentina/Buenos_Aires","Atlantic/Azores","Europe/London","Europe/Dublin",
  "Europe/Lisbon","Europe/Paris","Europe/Berlin","Europe/Madrid","Europe/Rome","Europe/Athens","Africa/Lagos","Africa/Accra",
  "Africa/Cairo","Africa/Johannesburg","Africa/Nairobi","Asia/Jerusalem","Asia/Dubai","Asia/Karachi","Asia/Kolkata",
  "Asia/Dhaka","Asia/Bangkok","Asia/Jakarta","Asia/Manila","Asia/Singapore","Asia/Shanghai","Asia/Seoul","Asia/Tokyo",
  "Australia/Perth","Australia/Adelaide","Australia/Brisbane","Australia/Sydney","Pacific/Guam","Pacific/Auckland","Pacific/Fiji",
];


/** A real IANA zone name, or null */
export const validZone = (tz) => { if (!tz) return null; try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return tz; } catch { return null; } };
/** The zone a place is in, or null when the country has several and no state or province was given */
export const zoneForPlace = ({ region, country } = {}) => {
	const c = country || 'US', r = String(region || '').toUpperCase();
	if (c === 'US') return US_STATE_ZONES[r] || null;
	return REGION_ZONES[c]?.[r] || (MULTI_ZONE_COUNTRIES.has(c) ? null : COUNTRY_ZONES[c] || null);
};
/** The zone people see for a member: their choice, or 'auto' → from where their profile says they live */
export const zoneOf = ({ timeZone, region, country } = {}) => (timeZone && timeZone !== 'auto' ? validZone(timeZone) : null) || validZone(zoneForPlace({ region, country }));
export const zoneLabel = (tz) => (tz || '').split('/').pop().replace(/_/g, ' ') || 'local';
export const clockIn = (ms, tz) => { try { return new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: tz || undefined }); } catch { return new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); } };
