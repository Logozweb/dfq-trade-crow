// Hardware Serial, IMEI, and VIN Validation Engine for DFQ Trade Escrow
// Free, in-house mathematical validation (Luhn Mod-10 for IMEI, ISO 3779 Mod-11 for VIN)
// with NHTSA vPIC open API integration for vehicle spec decoding.

const WMI_REGISTRY = {
  '1FA': { make: 'Ford', country: 'United States' },
  '1FT': { make: 'Ford Truck', country: 'United States' },
  '1GC': { make: 'Chevrolet', country: 'United States' },
  '1HG': { make: 'Honda', country: 'United States' },
  '1J4': { make: 'Jeep', country: 'United States' },
  '1N4': { make: 'Nissan', country: 'United States' },
  '2T1': { make: 'Toyota', country: 'Canada' },
  '3FA': { make: 'Ford', country: 'Mexico' },
  '3VW': { make: 'Volkswagen', country: 'Mexico' },
  '4T1': { make: 'Toyota', country: 'United States' },
  '5N1': { make: 'Nissan', country: 'United States' },
  '5YJ': { make: 'Tesla', country: 'United States' },
  '7SA': { make: 'Tesla Model Y', country: 'United States' },
  'JHM': { make: 'Honda', country: 'Japan' },
  'JM1': { make: 'Mazda', country: 'Japan' },
  'JN1': { make: 'Nissan', country: 'Japan' },
  'JT1': { make: 'Toyota', country: 'Japan' },
  'JTD': { make: 'Toyota', country: 'Japan' },
  'JTE': { make: 'Toyota / Lexus SUV', country: 'Japan' },
  'JTH': { make: 'Lexus', country: 'Japan' },
  'KL1': { make: 'Daewoo / GM', country: 'South Korea' },
  'KM8': { make: 'Hyundai', country: 'South Korea' },
  'KMH': { make: 'Hyundai', country: 'South Korea' },
  'KNA': { make: 'Kia', country: 'South Korea' },
  'KNM': { make: 'Renault Samsung', country: 'South Korea' },
  'SAJ': { make: 'Jaguar', country: 'United Kingdom' },
  'SAL': { make: 'Land Rover', country: 'United Kingdom' },
  'SHS': { make: 'Honda UK', country: 'United Kingdom' },
  'VF1': { make: 'Renault', country: 'France' },
  'VF3': { make: 'Peugeot', country: 'France' },
  'VF7': { make: 'Citroën', country: 'France' },
  'WAU': { make: 'Audi', country: 'Germany' },
  'WBA': { make: 'BMW', country: 'Germany' },
  'WBS': { make: 'BMW M Series', country: 'Germany' },
  'WDB': { make: 'Mercedes-Benz', country: 'Germany' },
  'WDD': { make: 'Mercedes-Benz', country: 'Germany' },
  'WMX': { make: 'Mercedes-AMG', country: 'Germany' },
  'WP0': { make: 'Porsche', country: 'Germany' },
  'WVW': { make: 'Volkswagen', country: 'Germany' },
  'YV1': { make: 'Volvo', country: 'Sweden' },
  'ZAR': { make: 'Alfa Romeo', country: 'Italy' },
  'ZFA': { make: 'Fiat', country: 'Italy' },
  'ZFF': { make: 'Ferrari', country: 'Italy' }
};

/**
 * Validates a 15-digit IMEI using the Luhn Algorithm (Mod-10).
 */
function validateImei(raw) {
  const clean = String(raw || '').replace(/\D/g, '');
  if (clean.length !== 15) {
    return {
      valid: false,
      clean,
      type: 'IMEI',
      error: `IMEI must be exactly 15 digits (received ${clean.length} digits)`
    };
  }

  let sum = 0;
  for (let i = 0; i < 15; i++) {
    let digit = parseInt(clean[i], 10);
    // Double every second digit (indexes 1, 3, 5, 7, 9, 11, 13)
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }

  const valid = (sum % 10 === 0);
  const tac = clean.slice(0, 8);
  const rbi = clean.slice(0, 2);

  // Broad reporting body identification
  let bodyDesc = 'Global Cellular Device';
  if (['35', '01'].includes(rbi)) bodyDesc = 'BABT / GCF Verified (iPhone, Pixel, High-Tier)';
  else if (['86'].includes(rbi)) bodyDesc = 'TAF Certified (Transsion, Xiaomi, BBK)';
  else if (['99'].includes(rbi)) bodyDesc = 'CDMA / 4G LTE Multi-Mode';

  return {
    valid,
    clean,
    type: 'IMEI',
    tac,
    bodyDesc,
    error: valid ? null : 'Invalid IMEI check digit. Luhn authenticity check failed.'
  };
}

/**
 * Validates a 17-character VIN using the ISO 3779 / NHTSA Mod-11 Check Digit Algorithm.
 */
function validateVin(raw) {
  const clean = String(raw || '').trim().toUpperCase();

  // VINs cannot contain I, O, or Q to prevent confusion with 1 and 0
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(clean)) {
    let reason = 'VIN must be exactly 17 alphanumeric characters';
    if (/[IOQ]/.test(clean)) {
      reason = 'VIN cannot contain letters I, O, or Q (confusable with 1 and 0)';
    }
    return {
      valid: false,
      clean,
      type: 'VIN',
      error: reason
    };
  }

  const transliterationMap = {
    A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8,
    J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
    S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
    '0': 0, '1': 1, '2': 2, '3': 3, '4': 4,
    '5': 5, '6': 6, '7': 7, '8': 8, '9': 9
  };

  const weights = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const char = clean[i];
    const val = transliterationMap[char] !== undefined ? transliterationMap[char] : 0;
    sum += val * weights[i];
  }

  const remainder = sum % 11;
  const expectedCheckDigit = remainder === 10 ? 'X' : String(remainder);
  const actualCheckDigit = clean[8]; // 9th character

  const valid = (expectedCheckDigit === actualCheckDigit);

  // WMI (World Manufacturer Identifier)
  const wmi = clean.slice(0, 3);
  const wmiInfo = WMI_REGISTRY[wmi] || { make: 'Automotive Vehicle', country: 'Global' };

  return {
    valid,
    clean,
    type: 'VIN',
    wmi,
    make: wmiInfo.make,
    country: wmiInfo.country,
    expectedCheckDigit,
    actualCheckDigit,
    error: valid ? null : `Invalid VIN check digit (expected "${expectedCheckDigit}", received "${actualCheckDigit}"). Potential counterfeit or typo.`
  };
}

/**
 * Free query to NHTSA vPIC open API (zero key required).
 * Returns decoded vehicle specifications.
 */
async function decodeVinNhtsa(vin) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);

    const url = `https://vpic.nhtsa.dot.gov/api/vehicles/decodevinvalues/${encodeURIComponent(vin)}?format=json`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (!res.ok) return null;
    const data = await res.json();
    const result = data?.Results?.[0];
    if (!result) return null;

    if (!result.Make && !result.Model) return null;

    return {
      make: result.Make || '',
      model: result.Model || '',
      year: result.ModelYear || '',
      vehicleType: result.VehicleType || '',
      bodyClass: result.BodyClass || '',
      driveType: result.DriveType || '',
      fuelType: result.FuelTypePrimary || '',
      plantCountry: result.PlantCountry || '',
      source: 'NHTSA vPIC (Official)'
    };
  } catch (err) {
    // Graceful fallback to local WMI table on timeout or offline
    return null;
  }
}

/**
 * Unified Serial / IMEI / VIN inspector.
 */
async function inspectHardwareSerial(input) {
  const trimmed = String(input || '').trim();
  if (!trimmed) {
    return {
      type: 'Empty',
      valid: false,
      message: 'No serial provided'
    };
  }

  // Check if exactly 15 digits (IMEI)
  const digitsOnly = trimmed.replace(/\D/g, '');
  if (digitsOnly.length === 15 && /^[0-9\s-]+$/.test(trimmed)) {
    const imeiRes = validateImei(trimmed);
    return {
      type: 'IMEI',
      valid: imeiRes.valid,
      clean: imeiRes.clean,
      tac: imeiRes.tac,
      bodyDesc: imeiRes.bodyDesc,
      message: imeiRes.valid
        ? `Authentic 15-Digit Cellular IMEI (Luhn Algorithm Passed)`
        : imeiRes.error,
      error: imeiRes.error
    };
  }

  // Check if 17 characters alphanumeric (VIN)
  const cleanVin = trimmed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleanVin.length === 17) {
    const vinRes = validateVin(cleanVin);
    let decodedSpecs = null;
    if (vinRes.valid) {
      decodedSpecs = await decodeVinNhtsa(cleanVin);
    }

    return {
      type: 'VIN',
      valid: vinRes.valid,
      clean: vinRes.clean,
      wmi: vinRes.wmi,
      make: decodedSpecs?.make || vinRes.make,
      model: decodedSpecs?.model || '',
      year: decodedSpecs?.year || '',
      country: decodedSpecs?.plantCountry || vinRes.country,
      bodyClass: decodedSpecs?.bodyClass || '',
      decodedSpecs,
      message: vinRes.valid
        ? `Authentic 17-Character VIN (${decodedSpecs ? `${decodedSpecs.year} ${decodedSpecs.make} ${decodedSpecs.model}` : vinRes.make})`
        : vinRes.error,
      error: vinRes.error
    };
  }

  // General hardware serial (Laptops, Appliances, Watches)
  const isValidFormat = trimmed.length >= 6 && /^[a-zA-Z0-9-_]+$/.test(trimmed);
  return {
    type: 'Serial',
    valid: isValidFormat,
    clean: trimmed,
    message: isValidFormat
      ? `Standard Hardware Serial (${trimmed.length} characters)`
      : `Serial number format should be at least 6 alphanumeric characters.`,
    error: isValidFormat ? null : 'Unusual format for hardware serial'
  };
}

module.exports = {
  validateImei,
  validateVin,
  decodeVinNhtsa,
  inspectHardwareSerial
};
