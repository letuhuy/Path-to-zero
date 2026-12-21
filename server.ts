import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiExtractorAvailable: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // Optional AI-assisted extraction of council minutes, plans, or resident notes into structured empirical atoms.
  // Requires human source verification before publication. Works gracefully when no API key is configured.
  app.post('/api/extract-atom', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error:
          'Optional AI extraction is not active in this environment. You can still enter and verify empirical atoms manually.',
        code: 'AI_UNAVAILABLE',
      });
      return;
    }

    const { sourceText, sourceTitle, sourceUrl } = req.body ?? {};
    if (typeof sourceText !== 'string' || sourceText.trim().length < 20) {
      res.status(400).json({
        error: 'Please provide at least 20 characters of source text to extract claims from.',
      });
      return;
    }

    if (sourceText.length > 25000) {
      res.status(400).json({
        error: 'Source text exceeds the 25,000-character limit per extraction pass.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You extract structured road safety empirical atoms from public municipal minutes, transportation reports, research abstracts, or citizen observations for Path to Zero (Calgary Collision Observatory). Never fabricate statistics, dates, or coordinates. Mark unverified or ambiguous claims conservatively. Separate direct observations from causal claims and institutional barriers.',
        input: `Source Title: ${typeof sourceTitle === 'string' ? sourceTitle : 'Unspecified'}\nSource URL: ${typeof sourceUrl === 'string' ? sourceUrl : 'Unspecified'}\n\nSource Excerpt:\n${sourceText.trim()}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              extractedAtoms: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    claim: { type: 'string' },
                    evidenceType: {
                      type: 'string',
                      enum: [
                        'direct_observation',
                        'statistical_association',
                        'causal_evidence',
                        'expert_assessment',
                        'citizen_report',
                        'hypothesis',
                        'model_prediction',
                      ],
                    },
                    responsibleAuthority: { type: 'string' },
                    relatedObstacles: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                    relatedInterventions: {
                      type: 'array',
                      items: { type: 'string' },
                    },
                    proposedMechanism: { type: 'string' },
                    estimatedCostNote: { type: 'string' },
                    confidence: {
                      type: 'string',
                      enum: ['high', 'moderate', 'low', 'uncertain'],
                    },
                    verificationNotes: { type: 'string' },
                  },
                  required: [
                    'claim',
                    'evidenceType',
                    'responsibleAuthority',
                    'confidence',
                    'verificationNotes',
                  ],
                },
              },
            },
            required: ['summary', 'extractedAtoms'],
          },
        },
      });

      const raw = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(raw);
      res.json({
        ...parsed,
        requiresHumanVerification: true,
        extractedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error('AI atom extraction error:', error);
      res.status(502).json({
        error:
          'Unable to complete automated extraction right now. You can add the claim manually and attach the source URL.',
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Path to Zero server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
