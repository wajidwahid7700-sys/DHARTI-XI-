import type { Team, TournamentSettings } from '../types';

function formatDueText(settings: TournamentSettings): string {
  if (settings.remaining_due_type === 'after_matches') {
    const count = settings.remaining_due_value || '1';
    return `${count} match ke baad`;
  }
  if (settings.remaining_due_type === 'specific_date') {
    return settings.remaining_due_value || 'Specified Date';
  }
  return 'Before Tournament';
}

function loadImageSafe(url: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
  stroke?: string,
  lineWidth = 1.5
) {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.clip();

  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);

  let drawW = w;
  let drawH = h;
  let offsetX = x;
  let offsetY = y;

  if (imgRatio > boxRatio) {
    drawH = h;
    drawW = h * imgRatio;
    offsetX = x - (drawW - w) / 2;
  } else {
    drawW = w;
    drawH = w / imgRatio;
    offsetY = y - (drawH - h) / 2;
  }

  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  ctx.restore();
}

function drawFallbackAvatar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  label: string
) {
  fillRoundRect(ctx, x, y, w, h, radius, '#E2E8F0', '#CBD5E1', 1);
  const initials = label
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('') || 'DCC';
  ctx.fillStyle = '#475569';
  ctx.font = `700 ${Math.round(w * 0.34)}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initials, x + w / 2, y + h / 2 + 1);
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function drawCrest(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Shield outline
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.lineTo(28, -22);
  ctx.lineTo(25, 10);
  ctx.quadraticCurveTo(22, 26, 0, 36);
  ctx.quadraticCurveTo(-22, 26, -25, 10);
  ctx.lineTo(-28, -22);
  ctx.closePath();
  ctx.fillStyle = '#065F46';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#F59E0B';
  ctx.stroke();

  // Inner cricket stumps
  ctx.strokeStyle = '#FEF3C7';
  ctx.lineWidth = 2.4;
  [-7, 0, 7].forEach((sx) => {
    ctx.beginPath();
    ctx.moveTo(sx, -14);
    ctx.lineTo(sx, 14);
    ctx.stroke();
  });
  // Bails
  ctx.beginPath();
  ctx.moveTo(-10, -15);
  ctx.lineTo(10, -15);
  ctx.stroke();

  // Cricket ball
  ctx.beginPath();
  ctx.arc(0, 21, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#DC2626';
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.restore();
}

function drawApprovedStamp(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-6 * Math.PI) / 180);

  const w = 248;
  const h = 92;
  const x = -w / 2;
  const y = -h / 2;

  // Stamp translucent backing
  fillRoundRect(ctx, x, y, w, h, 14, 'rgba(236, 253, 245, 0.92)', '#065F46', 4);
  roundRectPath(ctx, x + 6, y + 6, w - 12, h - 12, 9);
  ctx.strokeStyle = '#065F46';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#065F46';
  ctx.font = '700 10px "Oswald", sans-serif';
  ctx.fillText('OFFICIAL TOURNAMENT SEAL', 0, -27);

  ctx.fillStyle = '#B91C1C';
  ctx.font = '700 28px "Oswald", sans-serif';
  ctx.fillText('APPROVED', 0, -4);

  ctx.fillStyle = '#064E3B';
  ctx.font = '700 12px "Oswald", sans-serif';
  ctx.fillText('DHARTI CRICKET CLUB · JHAMPIR', 0, 19);

  ctx.fillStyle = '#047857';
  ctx.font = '700 9.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('B-LEVEL ENTRY CONFIRMED', 0, 33);

  ctx.restore();
}

export async function generateApprovedTeamImage(
  team: Team,
  settings: TournamentSettings
): Promise<{ dataUrl: string; blob: Blob }> {
  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue with available fonts
    }
  }

  // Preload team logo, captain photo, and all player photos in parallel
  const [logoImg, captainImg, ...playerImgs] = await Promise.all([
    loadImageSafe(team.logo_url),
    loadImageSafe(team.captain_photo_url),
    ...team.players.map((p) => loadImageSafe(p.photo_url)),
  ]);

  const width = 1080;
  const pad = 36;
  const contentW = width - pad * 2;

  const cols = 3;
  const gap = 14;
  const cardW = (contentW - gap * (cols - 1)) / cols;
  const cardH = 88;
  const rows = Math.max(1, Math.ceil(team.players.length / cols));

  const headerH = 146;
  const teamInfoH = 164;
  const feesH = 104;
  const squadHeaderH = 44;
  const squadGridH = rows * cardH + Math.max(0, rows - 1) * gap;
  const footerH = 110;

  const totalHeight =
    pad +
    headerH +
    20 +
    teamInfoH +
    16 +
    feesH +
    22 +
    squadHeaderH +
    12 +
    squadGridH +
    24 +
    footerH +
    pad;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = totalHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize image canvas.');
  }

  // Pure clean white background with subtle outer frame
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, totalHeight);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, width - 20, totalHeight - 20);

  let y = pad;

  // --- 1. OFFICIAL HEADER BANNER + STAMP ---
  const headerGrad = ctx.createLinearGradient(pad, y, pad + contentW, y + headerH);
  headerGrad.addColorStop(0, '#022C22');
  headerGrad.addColorStop(0.65, '#064E3B');
  headerGrad.addColorStop(1, '#0F7A3E');
  fillRoundRect(ctx, pad, y, contentW, headerH, 20, headerGrad, '#F59E0B', 2.5);

  drawCrest(ctx, pad + 54, y + headerH / 2, 1.05);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FCD34D';
  ctx.font = '700 13px "Oswald", sans-serif';
  ctx.fillText('OFFICIAL TOURNAMENT REGISTRATION CARD', pad + 104, y + 24);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 32px "Oswald", sans-serif';
  ctx.fillText('DHARTI CRICKET CLUB · JHAMPIR', pad + 104, y + 46);

  ctx.fillStyle = '#D1FAE5';
  ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('B-LEVEL CRICKET TOURNAMENT · ALL JHAMPIR LEVEL', pad + 104, y + 92);

  ctx.fillStyle = '#A7F3D0';
  ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('A-Level Players Strictly Not Allowed · Verified Official Squad', pad + 104, y + 117);

  // Stamp on the right of the header
  drawApprovedStamp(ctx, pad + contentW - 144, y + headerH / 2);

  y += headerH + 20;

  // --- 2. TEAM PROFILE CARD (NO TEAM ID, NO PASSWORD) ---
  fillRoundRect(ctx, pad, y, contentW, teamInfoH, 18, '#F8FAFC', '#CBD5E1', 1.5);

  const logoSize = 112;
  const logoX = pad + 22;
  const logoY = y + (teamInfoH - logoSize) / 2;
  const primaryTeamImg = logoImg || captainImg;
  if (primaryTeamImg) {
    drawCoverImage(ctx, primaryTeamImg, logoX, logoY, logoSize, logoSize, 16);
    roundRectPath(ctx, logoX, logoY, logoSize, logoSize, 16);
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    drawFallbackAvatar(ctx, logoX, logoY, logoSize, logoSize, 16, team.team_name);
  }

  const infoX = logoX + logoSize + 22;
  const rightBoxW = 250;
  const infoMaxW = contentW - (infoX - pad) - rightBoxW - 24;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#047857';
  ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('REGISTERED TEAM NAME', infoX, y + 20);

  ctx.fillStyle = '#020617';
  ctx.font = '700 34px "Oswald", sans-serif';
  ctx.fillText(fitText(ctx, team.team_name.toUpperCase(), infoMaxW), infoX, y + 38);

  ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#334155';
  const capLine = `Captain: ${team.captain_name || '—'}`;
  ctx.fillText(fitText(ctx, capLine, infoMaxW), infoX, y + 86);

  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.fillStyle = '#0F172A';
  ctx.fillText(`Cap Mobile: ${team.captain_mobile || '—'}`, infoX, y + 111);

  ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#475569';
  const vcLine = `Vice Captain: ${team.vice_captain_name || '—'}`;
  ctx.fillText(fitText(ctx, vcLine, infoMaxW), infoX, y + 135);

  // Right-side summary block
  const rx = pad + contentW - rightBoxW - 18;
  fillRoundRect(ctx, rx, y + 16, rightBoxW, teamInfoH - 32, 14, '#FFFFFF', '#E2E8F0', 1.5);

  const finalizedDate = (team.finalized_at || team.approved_at || new Date().toISOString());
  const formattedDate = new Date(finalizedDate).toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const metaRows: Array<[string, string, string]> = [
    ['Status', team.registration_status, '#047857'],
    ['Total Players', `${team.players.length} Players`, '#0F172A'],
    ['Payment', team.payment_status, team.payment_status === 'Payment Approved' ? '#047857' : '#B45309'],
    ['Date', formattedDate, '#334155'],
  ];

  metaRows.forEach(([label, val, color], idx) => {
    const ry = y + 30 + idx * 27;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748B';
    ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(label, rx + 14, ry);

    ctx.textAlign = 'right';
    ctx.fillStyle = color;
    ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(fitText(ctx, val, 142), rx + rightBoxW - 14, ry);
  });

  y += teamInfoH + 16;

  // --- 3. FEES & BAQAYA SUMMARY (4 BOXES) ---
  const advancePaid =
    team.payment_status === 'Payment Approved'
      ? team.advance_paid_amount || settings.advance_fee
      : 0;
  const remainingDue = team.remaining_paid
    ? 0
    : Math.max(0, settings.total_fee - advancePaid);

  const feeCards: Array<{
    title: string;
    value: string;
    sub: string;
    bg: string;
    border: string;
    valColor: string;
  }> = [
    {
      title: 'TOTAL REGISTRATION FEE',
      value: `Rs. ${settings.total_fee.toLocaleString()}`,
      sub: 'Official B-Level Fee',
      bg: '#F8FAFC',
      border: '#CBD5E1',
      valColor: '#020617',
    },
    {
      title: 'ADVANCE PAID',
      value: `Rs. ${advancePaid.toLocaleString()}`,
      sub: team.payment_method ? `Via ${team.payment_method}` : team.payment_status,
      bg: '#ECFDF5',
      border: '#A7F3D0',
      valColor: '#047857',
    },
    {
      title: 'BAQAYA (REMAINING)',
      value: team.remaining_paid ? 'Rs. 0' : `Rs. ${remainingDue.toLocaleString()}`,
      sub: team.remaining_paid ? 'Full Fee Paid' : 'Baqaya Baqi Hai',
      bg: team.remaining_paid ? '#ECFDF5' : '#FEF2F2',
      border: team.remaining_paid ? '#A7F3D0' : '#FECACA',
      valColor: team.remaining_paid ? '#047857' : '#B91C1C',
    },
    {
      title: 'BAQAYA DUE SCHEDULE',
      value: formatDueText(settings),
      sub: 'Tournament Fee Rule',
      bg: '#FFFBEB',
      border: '#FDE68A',
      valColor: '#92400E',
    },
  ];

  const feeGap = 12;
  const feeW = (contentW - feeGap * 3) / 4;
  feeCards.forEach((fc, idx) => {
    const fx = pad + idx * (feeW + feeGap);
    fillRoundRect(ctx, fx, y, feeW, feesH, 14, fc.bg, fc.border, 1.5);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#475569';
    ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(fc.title, fx + 14, y + 14);

    ctx.fillStyle = fc.valColor;
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText(fitText(ctx, fc.value, feeW - 28), fx + 14, y + 36);

    ctx.fillStyle = '#64748B';
    ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(fitText(ctx, fc.sub, feeW - 28), fx + 14, y + 72);
  });

  y += feesH + 22;

  // --- 4. SQUAD HEADER ---
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#020617';
  ctx.font = '700 22px "Oswald", sans-serif';
  ctx.fillText(`OFFICIAL REGISTERED SQUAD (${team.players.length} PLAYERS)`, pad, y + 18);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#047857';
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('B-Level Verified · No A-Level Players', pad + contentW, y + 18);

  ctx.strokeStyle = '#0F7A3E';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad, y + squadHeaderH - 4);
  ctx.lineTo(pad + contentW, y + squadHeaderH - 4);
  ctx.stroke();

  y += squadHeaderH + 12;

  // --- 5. ALL REGISTERED PLAYERS GRID ---
  team.players.forEach((player, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const px = pad + col * (cardW + gap);
    const py = y + row * (cardH + gap);

    const isLead = player.is_captain || player.is_vice_captain;
    fillRoundRect(
      ctx,
      px,
      py,
      cardW,
      cardH,
      14,
      isLead ? '#F0FDF4' : '#FFFFFF',
      isLead ? '#86EFAC' : '#CBD5E1',
      1.5
    );

    const photoSize = 64;
    const photoX = px + 12;
    const photoY = py + (cardH - photoSize) / 2;
    const img = playerImgs[idx];
    if (img) {
      drawCoverImage(ctx, img, photoX, photoY, photoSize, photoSize, 12);
      roundRectPath(ctx, photoX, photoY, photoSize, photoSize, 12);
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      drawFallbackAvatar(ctx, photoX, photoY, photoSize, photoSize, 12, player.full_name);
    }

    const tx = photoX + photoSize + 12;
    const textMaxW = cardW - (tx - px) - 12;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    ctx.fillStyle = '#64748B';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    const numStr = `#${String(idx + 1).padStart(2, '0')}`;
    ctx.fillText(numStr, tx, py + 14);

    if (player.is_captain || player.is_vice_captain) {
      ctx.fillStyle = player.is_captain ? '#047857' : '#B45309';
      ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        player.is_captain ? 'CAPTAIN' : 'VICE CAPTAIN',
        tx + 34,
        py + 14.5
      );
    }

    ctx.fillStyle = '#020617';
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(fitText(ctx, player.full_name, textMaxW), tx, py + 34);

    ctx.fillStyle = '#475569';
    ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(fitText(ctx, player.role, textMaxW), tx, py + 58);
  });

  y += squadGridH + 24;

  // --- 6. SIGNATURES & OFFICIAL FOOTER ---
  fillRoundRect(ctx, pad, y, contentW, footerH, 16, '#F8FAFC', '#CBD5E1', 1.5);

  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 1.5;

  // Captain signature line
  ctx.beginPath();
  ctx.moveTo(pad + 28, y + 54);
  ctx.lineTo(pad + 340, y + 54);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    `CAPTAIN SIGNATURE (${fitText(ctx, team.captain_name || 'Captain', 170)})`,
    pad + 28,
    y + 64
  );

  // Authorized organizer signature line
  ctx.beginPath();
  ctx.moveTo(pad + contentW - 360, y + 54);
  ctx.lineTo(pad + contentW - 28, y + 54);
  ctx.stroke();

  ctx.textAlign = 'right';
  ctx.fillStyle = '#065F46';
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('AUTHORIZED BY · DHARTI CRICKET CLUB JHAMPIR', pad + contentW - 28, y + 64);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    'Official Approved Team Picture · Shareable on WhatsApp & Print Ready',
    width / 2,
    y + 88
  );

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Failed to generate image file.'));
    }, 'image/png');
  });

  return { dataUrl, blob };
}
