import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ACCENT_SPECIALIST_SYSTEM_PROMPT } from './src/domain/accentSpecs.ts';
import {
  validateChatRequest,
  validateImageRequest,
  validateTtsRequest,
} from './src/domain/studioLogic.ts';
import { classifyGeminiError, getGeminiClient } from './server/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD =
  process.env.NODE_ENV === 'production' ||
  (process.env.NODE_ENV !== 'development' &&
    fs.existsSync(path.resolve(__dirname, 'dist', 'index.html')));

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, model: '2020 Hyundai Accent SE' });
  });

  const resolveApkPath = () => {
    const candidates = [
      path.resolve(__dirname, 'apk', 'Hyundai-Accent-3D-Studio.apk'),
    ];
    return candidates.find((p) => fs.existsSync(p)) ?? null;
  };

  const resolveOtaBundlePath = () => {
    const p = path.resolve(__dirname, 'ota', 'web-bundle.zip');
    return fs.existsSync(p) ? p : null;
  };

  const resolveOtaManifestPath = () => {
    const p = path.resolve(__dirname, 'ota', 'manifest.json');
    return fs.existsSync(p) ? p : null;
  };

  app.get('/api/apk-status', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const apkPath = resolveApkPath();
    if (!apkPath) {
      res.json({ available: false, sizeBytes: 0, downloadUrl: null });
      return;
    }
    const stat = fs.statSync(apkPath);
    res.json({
      available: true,
      fileName: 'Hyundai-Accent-3D-Studio.apk',
      sizeBytes: stat.size,
      downloadUrl: '/Hyundai-Accent-3D-Studio.apk',
      updatedAt: stat.mtime.toISOString(),
    });
  });

  app.get('/api/ota-manifest', (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store');
    const manifestPath = resolveOtaManifestPath();
    const bundlePath = resolveOtaBundlePath();
    if (!manifestPath || !bundlePath) {
      res.status(404).json({ available: false, error: 'OTA bundle not published yet.' });
      return;
    }
    try {
      const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as {
        version: string;
        updatedAt?: string;
        notes?: string;
      };
      const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
      const host = req.headers['x-forwarded-host'] || req.get('host');
      const origin = host ? `${proto}://${host}` : '';
      const bundleStat = fs.statSync(bundlePath);
      const bundleChecksum = crypto
        .createHash('sha256')
        .update(fs.readFileSync(bundlePath))
        .digest('hex');
      res.json({
        available: true,
        version: raw.version,
        updatedAt: raw.updatedAt || bundleStat.mtime.toISOString(),
        notes: raw.notes || '',
        checksum: bundleChecksum,
        bundleSizeBytes: bundleStat.size,
        bundleZipUrl: `${origin}/ota/web-bundle.zip`,
        apkUrl: `${origin}/Hyundai-Accent-3D-Studio.apk`,
      });
    } catch {
      res.status(500).json({ available: false, error: 'Failed to read OTA manifest.' });
    }
  });

  app.get('/ota/web-bundle.zip', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const bundlePath = resolveOtaBundlePath();
    if (!bundlePath) {
      res.status(404).json({ error: 'OTA web bundle not built yet.' });
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="web-bundle.zip"');
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(bundlePath);
  });

  app.get('/Hyundai-Accent-3D-Studio.apk', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const apkPath = resolveApkPath();
    if (!apkPath) {
      res.status(404).json({ error: 'APK file not built yet.' });
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="Hyundai-Accent-3D-Studio.apk"');
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(apkPath);
  });

  /** Multi-turn Hyundai Accent SE Specialist Chat */
  app.post('/api/chat', async (req, res) => {
    const parsed = validateChatRequest(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const { message, model, history, vehicleSummary } = parsed.value;

    try {
      const ai = getGeminiClient();
      const systemInstruction = vehicleSummary
        ? `${ACCENT_SPECIALIST_SYSTEM_PROMPT}\n\nCurrent 3D Studio Configuration visible to the user: ${vehicleSummary}`
        : ACCENT_SPECIALIST_SYSTEM_PROMPT;

      const chat = ai.chats.create({
        model,
        history: history.map((item) => ({
          role: item.role,
          parts: [{ text: item.text }],
        })),
        config: {
          systemInstruction,
        },
      });

      const response = await chat.sendMessage({ message });
      const reply = response.text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'The specialist returned an empty response. Please try again.' });
        return;
      }

      res.json({ reply, model });
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({ error: classified.message, hint: classified.hint });
    }
  });

  /** Text-to-Speech Narration via gemini-3.8-flash-tts */
  app.post('/api/tts', async (req, res) => {
    const parsed = validateTtsRequest(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const { text, voiceName, style } = parsed.value;

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: {
                  style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const audioPart = response.candidates?.[0]?.content?.parts?.find(
        (part) => part.inlineData?.data,
      );
      const base64Audio = audioPart?.inlineData?.data;
      const mimeType = audioPart?.inlineData?.mimeType || 'audio/wav';

      if (!base64Audio) {
        res.status(502).json({ error: 'Audio synthesis did not return a playable clip.' });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType,
        model: 'gemini-3.8-flash-tts',
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({ error: classified.message, hint: classified.hint });
    }
  });

  /** High-Quality Studio Image Generation via gemini-3-pro-image-preview (1K / 2K / 4K) */
  app.post('/api/generate-image', async (req, res) => {
    const parsed = validateImageRequest(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const { prompt, imageSize, aspectRatio } = parsed.value;

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3-pro-image-preview',
        contents: {
          parts: [{ text: prompt }],
        },
        config: {
          imageConfig: {
            aspectRatio,
            imageSize,
          },
        },
      });

      let imageDataUrl: string | null = null;
      let caption = '';

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data && !imageDataUrl) {
          const mime = part.inlineData.mimeType ?? 'image/png';
          imageDataUrl = `data:${mime};base64,${part.inlineData.data}`;
        } else if (part.text) {
          caption += part.text;
        }
      }

      if (!imageDataUrl) {
        res.status(502).json({
          error: 'Image generation completed without returning an image.',
        });
        return;
      }

      res.json({
        imageDataUrl,
        caption: caption.trim(),
        imageSize,
        aspectRatio,
        model: 'gemini-3-pro-image-preview',
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({ error: classified.message, hint: classified.hint });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.get('*', async (req, res, next) => {
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        let html = fs.readFileSync(templatePath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        next(e);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`2020 Hyundai Accent SE 3D Studio running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
