import { getTMDBImageUrl } from "@/lib/tmdb";
import { loadStoryImage } from "@/lib/storyImageLoader";
import gavetaLogo from "@/assets/gavettalogo.png";

export interface StoryShareContent {
  title: string;
  posterUrl?: string;
  backdropUrl?: string;
  type: 'movie' | 'series';
  rating?: number | null;
  userHandle?: string | null;
  tmdbId?: number;
}

export interface RetrospectiveStoryData {
  periodLabel: string;
  titlesWatched: number;
  moviesWatched: number;
  seriesWatched: number;
  episodesWatched: number;
  totalHours: number;
  topGenres: string[];
  topTitle?: { title: string; rating: number; posterUrl?: string | null } | null;
  mostActiveMonthLabel?: string | null;
  brazilianPct?: number | null;
  userHandle?: string | null;
}

export function buildShareUrl(content: StoryShareContent): string {
  if (!content.tmdbId) return 'https://gavetta.com.br';
  const prefix = content.type === 'movie' ? 'm' : 's';
  return `https://gavetta.com.br/${prefix}/${content.tmdbId}`;
}

/** Quadro no lugar do pôster quando a imagem não carrega: o story nunca sai com buraco. */
function drawPosterPlaceholder(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  const r = 24;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#2a2a4a');
  g.addColorStop(1, '#151528');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = '120px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('🎬', x + w / 2, y + h / 2 + 40);
  ctx.restore();
}

/**
 * O logo tem letras escuras e sumia no fundo escuro do story. Desenha clareando
 * só os pixels escuros (as letras); as barras coloridas do ícone ficam iguais.
 */
function drawLogoOnDark(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = 2;
  const off = document.createElement('canvas');
  off.width = Math.round(w * scale);
  off.height = Math.round(h * scale);
  const octx = off.getContext('2d');
  if (!octx) { ctx.drawImage(img, x, y, w, h); return; }
  octx.drawImage(img, 0, 0, off.width, off.height);
  try {
    const data = octx.getImageData(0, 0, off.width, off.height);
    const px = data.data;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] === 0) continue;
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      if (lum < 90) { px[i] = 255; px[i + 1] = 255; px[i + 2] = 255; }
    }
    octx.putImageData(data, 0, 0);
  } catch {
    // sem acesso aos pixels: desenha como está
  }
  ctx.drawImage(off, x, y, w, h);
}

export async function generateStoryImage(content: StoryShareContent): Promise<Blob | null> {
    const shareUrlDisplay = buildShareUrl(content).replace(/^https?:\/\//, '');
    const STORY_WIDTH = 1080;
    const STORY_HEIGHT = 1920;

    const canvas = document.createElement('canvas');
    canvas.width = STORY_WIDTH;
    canvas.height = STORY_HEIGHT;
    const ctx = canvas.getContext('2d');

    if (!ctx) return null;

    // Fundo gradiente escuro base
    const gradient = ctx.createLinearGradient(0, 0, 0, STORY_HEIGHT);
    gradient.addColorStop(0, '#0f0f1a');
    gradient.addColorStop(0.5, '#1a1a2e');
    gradient.addColorStop(1, '#0d0d1a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

    // Backdrop com blur como fundo (glassmorphism)
    let backdropUrl = content.backdropUrl;
    if (backdropUrl && backdropUrl.startsWith("/")) {
      backdropUrl = getTMDBImageUrl(backdropUrl, "w500");
    }
    let dominantColor = { r: 100, g: 80, b: 180 }; // fallback purple
    if (backdropUrl) {
      const backdropImg = await loadStoryImage(backdropUrl);
      if (backdropImg) {
        // Extrair cor dominante do backdrop
        const sampleCanvas = document.createElement('canvas');
        sampleCanvas.width = 50;
        sampleCanvas.height = 50;
        const sampleCtx = sampleCanvas.getContext('2d');
        if (sampleCtx) {
          sampleCtx.drawImage(backdropImg, 0, 0, 50, 50);
          const imageData = sampleCtx.getImageData(0, 0, 50, 50).data;
          let rSum = 0, gSum = 0, bSum = 0, count = 0;
          for (let i = 0; i < imageData.length; i += 16) {
            rSum += imageData[i];
            gSum += imageData[i + 1];
            bSum += imageData[i + 2];
            count++;
          }
          dominantColor = {
            r: Math.round(rSum / count),
            g: Math.round(gSum / count),
            b: Math.round(bSum / count),
          };
        }

        // Criar canvas temporário para aplicar blur
        const blurCanvas = document.createElement('canvas');
        blurCanvas.width = STORY_WIDTH;
        blurCanvas.height = STORY_HEIGHT;
        const blurCtx = blurCanvas.getContext('2d');
        if (blurCtx) {
          const imgRatio = backdropImg.width / backdropImg.height;
          const canvasRatio = STORY_WIDTH / STORY_HEIGHT;
          let drawWidth, drawHeight, drawX, drawY;
          if (imgRatio > canvasRatio) {
            drawHeight = STORY_HEIGHT;
            drawWidth = STORY_HEIGHT * imgRatio;
            drawX = (STORY_WIDTH - drawWidth) / 2;
            drawY = 0;
          } else {
            drawWidth = STORY_WIDTH;
            drawHeight = STORY_WIDTH / imgRatio;
            drawX = 0;
            drawY = (STORY_HEIGHT - drawHeight) / 2;
          }
          blurCtx.filter = 'blur(40px) saturate(1.4)';
          blurCtx.drawImage(backdropImg, drawX, drawY, drawWidth, drawHeight);
          blurCtx.filter = 'none';

          ctx.globalAlpha = 0.5;
          ctx.drawImage(blurCanvas, 0, 0);
          ctx.globalAlpha = 1.0;

          const overlayGradient = ctx.createLinearGradient(0, 0, 0, STORY_HEIGHT);
          overlayGradient.addColorStop(0, 'rgba(15, 15, 26, 0.7)');
          overlayGradient.addColorStop(0.4, 'rgba(26, 26, 46, 0.5)');
          overlayGradient.addColorStop(0.7, 'rgba(26, 26, 46, 0.5)');
          overlayGradient.addColorStop(1, 'rgba(13, 13, 26, 0.8)');
          ctx.fillStyle = overlayGradient;
          ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
        }
      }
    }
    // Carregar pôster via fetch (evita CORS)
    let posterUrl = content.posterUrl;
    // Resolve TMDB relative paths to full URLs
    if (posterUrl && posterUrl.startsWith("/")) {
      posterUrl = getTMDBImageUrl(posterUrl, "w500");
    }
    if (posterUrl) {
      const posterImg = await loadStoryImage(posterUrl);
      if (posterImg) {
        // Desenhar pôster centralizado com bordas arredondadas
        const posterWidth = 600;
        const posterHeight = 900;
        const posterX = (STORY_WIDTH - posterWidth) / 2;
        const posterY = 350;
        const radius = 24;

        // Glow colorido ao redor do pôster usando cor dominante do backdrop
        const { r, g, b } = dominantColor;
        ctx.save();
        ctx.shadowColor = `rgba(${r}, ${g}, ${b}, 0.7)`;
        ctx.shadowBlur = 60;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.15)`;
        // Desenhar rect arredondado para gerar o glow
        const glowPad = 8;
        ctx.beginPath();
        ctx.moveTo(posterX - glowPad + radius, posterY - glowPad);
        ctx.lineTo(posterX + posterWidth + glowPad - radius, posterY - glowPad);
        ctx.quadraticCurveTo(posterX + posterWidth + glowPad, posterY - glowPad, posterX + posterWidth + glowPad, posterY - glowPad + radius);
        ctx.lineTo(posterX + posterWidth + glowPad, posterY + posterHeight + glowPad - radius);
        ctx.quadraticCurveTo(posterX + posterWidth + glowPad, posterY + posterHeight + glowPad, posterX + posterWidth + glowPad - radius, posterY + posterHeight + glowPad);
        ctx.lineTo(posterX - glowPad + radius, posterY + posterHeight + glowPad);
        ctx.quadraticCurveTo(posterX - glowPad, posterY + posterHeight + glowPad, posterX - glowPad, posterY + posterHeight + glowPad - radius);
        ctx.lineTo(posterX - glowPad, posterY - glowPad + radius);
        ctx.quadraticCurveTo(posterX - glowPad, posterY - glowPad, posterX - glowPad + radius, posterY - glowPad);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Sombra do pôster
        ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
        ctx.shadowBlur = 40;
        ctx.shadowOffsetY = 15;

        // Clip arredondado
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(posterX + radius, posterY);
        ctx.lineTo(posterX + posterWidth - radius, posterY);
        ctx.quadraticCurveTo(posterX + posterWidth, posterY, posterX + posterWidth, posterY + radius);
        ctx.lineTo(posterX + posterWidth, posterY + posterHeight - radius);
        ctx.quadraticCurveTo(posterX + posterWidth, posterY + posterHeight, posterX + posterWidth - radius, posterY + posterHeight);
        ctx.lineTo(posterX + radius, posterY + posterHeight);
        ctx.quadraticCurveTo(posterX, posterY + posterHeight, posterX, posterY + posterHeight - radius);
        ctx.lineTo(posterX, posterY + radius);
        ctx.quadraticCurveTo(posterX, posterY, posterX + radius, posterY);
        ctx.closePath();
        ctx.clip();

        ctx.drawImage(posterImg, posterX, posterY, posterWidth, posterHeight);
        ctx.restore();
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
      } else {
        drawPosterPlaceholder(ctx, (STORY_WIDTH - 600) / 2, 350, 600, 900);
      }
    } else {
      drawPosterPlaceholder(ctx, (STORY_WIDTH - 600) / 2, 350, 600, 900);
    }

    // Carregar e desenhar logo Gavetta no topo
    await new Promise<void>((resolve) => {
      const logoImg = new Image();
      logoImg.onload = () => {
        const logoHeight = 50;
        const logoWidth = (logoImg.width / logoImg.height) * logoHeight;
        drawLogoOnDark(ctx, logoImg, (STORY_WIDTH - logoWidth) / 2, 80, logoWidth, logoHeight);
        resolve();
      };
      logoImg.onerror = () => {
        // Fallback texto
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 44px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Gavetta', STORY_WIDTH / 2, 115);
        resolve();
      };
      logoImg.src = gavetaLogo;
    });

    // Tipo de conteúdo
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.font = '500 30px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const typeLabel = content.type === 'movie' ? '🎬 Filme' : '📺 Série';
    ctx.fillText(typeLabel, STORY_WIDTH / 2, 230);

    // Rating do usuário (se existir)
    if (content.rating && content.rating > 0) {
      const ratingY = 280;
      const starSize = 28;
      const starGap = 6;
      const totalStars = 10;
      const totalWidth = totalStars * starSize + (totalStars - 1) * starGap;
      const startX = (STORY_WIDTH - totalWidth) / 2;

      for (let i = 0; i < totalStars; i++) {
        const cx = startX + i * (starSize + starGap) + starSize / 2;
        const cy = ratingY;
        if (i < content.rating) {
          ctx.fillStyle = '#eab308'; // yellow-500
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        }
        // Draw star shape
        const spikes = 5;
        const outerRadius = starSize / 2;
        const innerRadius = outerRadius * 0.4;
        ctx.beginPath();
        for (let j = 0; j < spikes * 2; j++) {
          const radius = j % 2 === 0 ? outerRadius : innerRadius;
          const angle = (Math.PI / 2 * -1) + (Math.PI / spikes) * j;
          const x = cx + Math.cos(angle) * radius;
          const y = cy + Math.sin(angle) * radius;
          if (j === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
      }

      // Rating text
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 36px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(`${content.rating}/10`, STORY_WIDTH / 2, ratingY + 50);
    }

    // Título
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
    ctx.shadowBlur = 15;
    const maxWidth = STORY_WIDTH - 120;
    let fontSize = 64;
    ctx.font = `bold ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    while (ctx.measureText(content.title).width > maxWidth && fontSize > 32) {
      fontSize -= 4;
      ctx.font = `bold ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    }

    // Quebrar em linhas
    const words = content.title.split(' ');
    const lines: string[] = [];
    let currentLine = '';
    words.forEach((word) => {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(testLine).width > maxWidth) {
        if (currentLine) lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    });
    if (currentLine) lines.push(currentLine);

    const lineHeight = fontSize * 1.3;
    const titleStartY = 1380;
    lines.forEach((line, i) => {
      ctx.fillText(line, STORY_WIDTH / 2, titleStartY + i * lineHeight);
    });

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;

    // Linha separadora decorativa
    const separatorY = titleStartY + lines.length * lineHeight + 40;
    const sepGradient = ctx.createLinearGradient(STORY_WIDTH / 2 - 100, 0, STORY_WIDTH / 2 + 100, 0);
    sepGradient.addColorStop(0, 'rgba(255,255,255,0)');
    sepGradient.addColorStop(0.5, 'rgba(255,255,255,0.4)');
    sepGradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sepGradient;
    ctx.fillRect(STORY_WIDTH / 2 - 100, separatorY, 200, 2);

    // Handle do usuário
    if (content.userHandle) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.font = '500 30px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(`@${content.userHandle}`, STORY_WIDTH / 2, separatorY + 50);
    }

    // CTA na parte inferior
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 32px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText('Crie sua conta grátis!', STORY_WIDTH / 2, STORY_HEIGHT - 170);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.font = '600 28px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(shareUrlDisplay, STORY_WIDTH / 2, STORY_HEIGHT - 120);


    // Converter para blob
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/png', 0.95);
    });
}

export async function generateRetrospectiveImage(data: RetrospectiveStoryData): Promise<Blob | null> {
    const STORY_WIDTH = 1080;
    const STORY_HEIGHT = 1920;
    const canvas = document.createElement('canvas');
    canvas.width = STORY_WIDTH;
    canvas.height = STORY_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Fundo escuro com gradiente sutil
    const bg = ctx.createLinearGradient(0, 0, STORY_WIDTH, STORY_HEIGHT);
    bg.addColorStop(0, '#0b0b14');
    bg.addColorStop(0.5, '#17172b');
    bg.addColorStop(1, '#090912');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

    // Brilho radial suave no topo
    const glow = ctx.createRadialGradient(STORY_WIDTH / 2, 260, 40, STORY_WIDTH / 2, 260, 620);
    glow.addColorStop(0, 'rgba(234, 179, 8, 0.22)');
    glow.addColorStop(1, 'rgba(234, 179, 8, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

    // Logo Gavetta no topo
    await new Promise<void>((resolve) => {
      const logoImg = new Image();
      logoImg.onload = () => {
        const logoHeight = 48;
        const logoWidth = (logoImg.width / logoImg.height) * logoHeight;
        drawLogoOnDark(ctx, logoImg, (STORY_WIDTH - logoWidth) / 2, 90, logoWidth, logoHeight);
        resolve();
      };
      logoImg.onerror = () => {
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 42px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Gavetta', STORY_WIDTH / 2, 125);
        resolve();
      };
      logoImg.src = gavetaLogo;
    });

    const fontStack = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';

    // Cabeçalho da retrospectiva
    ctx.fillStyle = '#eab308';
    ctx.font = `700 30px ${fontStack}`;
    ctx.fillText('MINHA RETROSPECTIVA', STORY_WIDTH / 2, 225);

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 84px ${fontStack}`;
    ctx.fillText(data.periodLabel, STORY_WIDTH / 2, 325);

    if (data.userHandle) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.font = `500 32px ${fontStack}`;
      ctx.fillText(`@${data.userHandle}`, STORY_WIDTH / 2, 385);
    }

    // Helper de retângulo arredondado
    const drawRoundRect = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    };

    // 3 cartões de métricas principais
    const metrics = [
      { value: String(data.titlesWatched), label: 'Títulos assistidos', sub: `${data.moviesWatched} filmes · ${data.seriesWatched} séries` },
      { value: String(data.episodesWatched), label: 'Episódios', sub: 'marcados como vistos' },
      { value: `${data.totalHours.toLocaleString('pt-BR')}h`, label: 'Horas assistidas', sub: 'tempo total em tela' },
    ];

    const cardW = 296;
    const cardH = 230;
    const gap = 24;
    const totalW = cardW * 3 + gap * 2;
    const startX = (STORY_WIDTH - totalW) / 2;
    const cardsY = 455;

    metrics.forEach((m, i) => {
      const x = startX + i * (cardW + gap);
      drawRoundRect(x, cardsY, cardW, cardH, 24);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `800 62px ${fontStack}`;
      ctx.fillText(m.value, x + cardW / 2, cardsY + 100);

      ctx.fillStyle = '#eab308';
      ctx.font = `600 24px ${fontStack}`;
      ctx.fillText(m.label, x + cardW / 2, cardsY + 148);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.font = `500 20px ${fontStack}`;
      ctx.fillText(m.sub, x + cardW / 2, cardsY + 188);
    });

    let cursorY = cardsY + cardH + 60;

    // Destaque #1 por nota (com pôster se disponível)
    if (data.topTitle) {
      const boxX = 72;
      const boxW = STORY_WIDTH - 144;
      const boxH = 310;
      drawRoundRect(boxX, cursorY, boxW, boxH, 28);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();

      let posterUrl = data.topTitle.posterUrl ?? undefined;
      if (posterUrl && posterUrl.startsWith('/')) {
        posterUrl = getTMDBImageUrl(posterUrl, 'w300');
      }
      const posterImg = posterUrl ? await loadStoryImage(posterUrl) : null;
      const textX = posterImg ? boxX + 230 : boxX + 44;

      if (posterImg) {
        const pw = 160;
        const ph = 240;
        const px = boxX + 36;
        const py = cursorY + 35;
        ctx.save();
        drawRoundRect(px, py, pw, ph, 16);
        ctx.clip();
        ctx.drawImage(posterImg, px, py, pw, ph);
        ctx.restore();
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = '#eab308';
      ctx.font = `700 26px ${fontStack}`;
      ctx.fillText('FAVORITO DO PERÍODO', textX, cursorY + 95);

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 44px ${fontStack}`;
      const maxTitleW = boxX + boxW - textX - 36;
      let displayTitle = data.topTitle.title;
      while (ctx.measureText(displayTitle).width > maxTitleW && displayTitle.length > 4) {
        displayTitle = `${displayTitle.slice(0, -2)}…`;
      }
      ctx.fillText(displayTitle, textX, cursorY + 165);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.font = `700 34px ${fontStack}`;
      ctx.fillText(`★ ${data.topTitle.rating}/10`, textX, cursorY + 230);

      cursorY += boxH + 54;
    }

    // Gêneros mais assistidos
    if (data.topGenres.length > 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.font = `600 26px ${fontStack}`;
      ctx.fillText('GÊNEROS MAIS ASSISTIDOS', STORY_WIDTH / 2, cursorY + 30);

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 40px ${fontStack}`;
      ctx.fillText(data.topGenres.slice(0, 3).join('  ·  '), STORY_WIDTH / 2, cursorY + 90);
      cursorY += 150;
    }

    // Destaques extras (mês mais ativo + % cinema brasileiro)
    const highlights: string[] = [];
    if (data.mostActiveMonthLabel) {
      highlights.push(`Mês mais ativo: ${data.mostActiveMonthLabel}`);
    }
    if (typeof data.brazilianPct === 'number' && data.brazilianPct > 0) {
      highlights.push(`Cinema brasileiro: ${data.brazilianPct.toLocaleString('pt-BR')}%`);
    }

    ctx.textAlign = 'center';
    highlights.forEach((line, idx) => {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.font = `500 30px ${fontStack}`;
      ctx.fillText(line, STORY_WIDTH / 2, cursorY + 36 + idx * 54);
    });

    // Rodapé
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 32px ${fontStack}`;
    ctx.fillText('Acompanhe seus filmes e séries', STORY_WIDTH / 2, STORY_HEIGHT - 165);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.font = `600 28px ${fontStack}`;
    ctx.fillText('gavetta.com.br', STORY_WIDTH / 2, STORY_HEIGHT - 115);

    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/png', 0.95);
    });
}
