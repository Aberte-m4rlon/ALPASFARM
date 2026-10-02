/**
 * Vercel Serverless Function — Public Animal Profile Endpoint
 * GET /api/public-animal?id=:id
 *
 * Securely serves public animal profiles and authorized owner contact details.
 * Enforces data isolation and respects owner privacy preferences:
 * - Omits internal database IDs, user IDs, private medical logs, and activity records.
 * - Filters owner contact number, email, and location based on owner privacy flags.
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { applyApiCors } from './_lib/cors';
import { createClient } from '@supabase/supabase-js';

const KNOWN_PROJECT_REF = 'hhhagfydxhetspmudyrl';
const KNOWN_SUPABASE_URL = 'https://hhhagfydxhetspmudyrl.supabase.co';
function resolveCredentials(): { url: string; key: string } {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || KNOWN_SUPABASE_URL;

  // Extract project ref from url
  const targetRef = new URL(url).hostname.split('.')[0] || KNOWN_PROJECT_REF;

  // 1. MUST prioritize valid service_role keys to bypass RLS and enable auth.admin
  const serviceRoleCandidates = [
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    process.env.SUPABASE_SERVICE_KEY,
  ].filter(Boolean) as string[];

  for (const candidate of serviceRoleCandidates) {
    try {
      const parts = candidate.split('.');
      if (parts.length === 3) {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
        if (payload.ref === targetRef && payload.role === 'service_role') {
          return { url, key: candidate };
        }
      }
    } catch {
      // Continue search
    }
  }

  return { url, key: '' };
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  // CORS Headers
  applyApiCors(req, res);
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const { id } = req.query;

  if (!id || typeof id !== 'string') {
    res.status(400).json({ error: 'Kailangan ang animal ID o Tag ID.' });
    return;
  }

  const cleanId = id.trim();
  const { url: supabaseUrl, key: supabaseKey } = resolveCredentials();
  if (!supabaseKey) {
    res.status(500).json({ error: 'Public animal service is not configured.' });
    return;
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const fields = `
      tag_id,
      name,
      species,
      breed,
      sex,
      date_of_birth,
      color_markings,
      photo_url,
      notes,
      created_at,
      user_id
    `;

    const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cleanId);
    let animals: any[] | null = null;
    let animalErr: any = null;

    // 1. If cleanId is UUID, search by ID first
    if (isUUID) {
      const result = await supabase
        .from('animals')
        .select(fields)
        .eq('id', cleanId)
        .eq('archived', false)
        .limit(1);

      animals = result.data;
      animalErr = result.error;
    }

    // 2. If not found by UUID or cleanId is a Tag ID, search by tag_id
    if (!animals || animals.length === 0) {
      const tagResult = await supabase
        .from('animals')
        .select(fields)
        .ilike('tag_id', cleanId)
        .eq('archived', false)
        .limit(1);

      if (tagResult.data && tagResult.data.length > 0) {
        animals = tagResult.data;
        animalErr = null;
      } else if (!animalErr) {
        animalErr = tagResult.error;
      }
    }

    if (animalErr || !animals || animals.length === 0) {
      res.status(404).json({
        error: 'Hindi makita ang profile ng kambing o tupa.',
        details: 'Maaaring mali o expired ang QR/profile link, o tinanggal na ang tala ng kambing o tupa na ito sa ALPASFARM.',
      });
      return;
    }

    const animal = animals[0];
    const userId = animal.user_id;

    // 3. Fetch owner profile & farm settings
    let ownerName: string | null = null;
    let farmName = 'AlpasFarm';
    let ownerEmail: string | null = null;
    let ownerPhone: string | null = null;
    let farmLocation: string | null = null;

    if (userId) {
      // Profile
      try {
        const { data: pData } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', userId)
          .limit(1);

        if (pData && pData.length > 0) {
          ownerName = pData[0].full_name || null;
        }
      } catch {
        // Non-fatal
      }

      // Settings
      try {
        const { data: sData } = await supabase
          .from('settings')
          .select('farm_name')
          .eq('user_id', userId)
          .limit(1);

        if (sData && sData.length > 0 && sData[0].farm_name) {
          farmName = sData[0].farm_name;
        }
      } catch {
        // Non-fatal
      }

      // User metadata & contact info via Admin API
      try {
        const { data: userData } = await supabase.auth.admin.getUserById(userId);
        if (userData?.user) {
          const meta = userData.user.user_metadata || {};
          const metaEmail = userData.user.email || meta.email;
          const metaPhone = userData.user.phone || meta.phone || meta.contact_number;
          const metaLocation = meta.location || meta.farm_location;

          // For lost animal recovery: owner name & phone are public by default if registered
          if (metaPhone && meta.show_contact_number === true) {
            ownerPhone = String(metaPhone);
          }
          if (metaLocation && meta.show_farm_location === true) {
            farmLocation = String(metaLocation);
          }
          if ((metaEmail || ownerEmail) && meta.show_email === true) {
            ownerEmail = String(metaEmail);
          }
          if (!ownerName && meta.full_name) {
            ownerName = meta.full_name;
          }
          if ((!farmName || farmName === 'AlpasFarm') && meta.farm_name) {
            farmName = meta.farm_name;
          }
        }
      } catch {
        // Non-fatal
      }
    }

    if (!farmName) farmName = 'ALPASFARM Farm';
    if (!ownerName) ownerName = 'ALPASFARM Registered Owner';

    // 4. Return clean, secure public payload (NO internal IDs, NO private health logs)
    res.status(200).json({
      tag_id: animal.tag_id,
      name: animal.name,
      species: animal.species,
      breed: animal.breed,
      sex: animal.sex,
      date_of_birth: animal.date_of_birth,
      color_markings: animal.color_markings,
      photo_url: animal.photo_url,
      farm_name: farmName,
      owner_name: ownerName,
      owner_email: ownerEmail,
      owner_phone: ownerPhone,
      farm_location: farmLocation,
      registered_on: animal.created_at,
      verified: true,
    });
  } catch (err: any) {
    res.status(500).json({
      error: 'Hindi ma-load ang tala ng kambing o tupa.',
      details: err?.message || 'Internal server error',
    });
  }
}
