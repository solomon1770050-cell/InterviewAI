# Project memory

## Product intent & audience

- InterviewAI: AI mock interview platform. 100% frontend (React + Vite + TypeScript + Tailwind), no backend or database.
- Users bring their own LLM API keys (Google Gemini, Groq, OpenRouter) — keys stored only in localStorage, sent only to the chosen provider.
- Audience: job candidates practicing interviews using their resume + optional job description.
- Flow: Setup screen → Settings modal (keys) → Interview room (chat + avatar + voice + optional camera analysis) → Results screen (JSON scorecard + speech metrics + body language report).

## Brand personality & voice

- Professional, modern, clean — a realistic hiring-manager feel.
- Interviewer persona: conversational, brief, one question at a time; difficulty adapts to answers; no feedback during the interview.
- Errors surface as friendly messages with retry options (invalid key, rate limit, network, unsupported browser).

## Visual design & UX direction

- Dark/light mode toggle; mobile responsive; polished production-quality UI (Lucide icons only; no extra UI/icon packages beyond the approved set).
- Folder structure: `components`, `services/llm`, `services/resume`, `hooks`, `types`; `@/` path alias.
- Avatar: `<InterviewerAvatar />` pulsing orb with status label; props `emotion`, `isSpeaking`, `audioLevel`, `status` — isolated for future 3D swap.
- Interview room: chat transcript on the side, avatar on main stage, question counter, live timer, "End interview" button, text input.
- Voice UI: voice/text-only toggle (choice persisted); push-to-talk mic with live interim transcript; editable answer draft. Voice settings popover: voice picker (English preferred), speed 0.7x–1.4x, replay last reply. Friendly unsupported-browser fallbacks for recognition and TTS.
- Camera analysis UI: explicit consent dialog before start (local-only processing note, nothing recorded/uploaded); small self-view with hide toggle; subtle live "eye contact" gauge quantized to 5% steps to avoid flicker/re-renders.
- Results: overall /100 ring, per-category bars, expandable per-question feedback, improvement plan, speech metrics card (WPM, filler words, pauses, speaking time), and a "Body Language" section (eye contact %, posture score, expressiveness, blink rate, fidget time, bar-chart timeline of eye contact, 3–5 tips, heuristic-estimate disclaimer).
- Resume parsing entirely in-browser: pdf.js for PDF, mammoth for DOCX, plus paste option.

## Decisions, constraints & rationale

- All LLM calls via `callLLM(messages)` provider abstraction (Gemini; Groq via OpenAI-compatible API; OpenRouter). Interviewer replies are strict JSON `{text, emotion, phase}` with auto-retry on malformed output.
- Phased flow: intro/warm-up → resume deep-dive → role-specific → behavioral → "any questions for us?".
- Default models: `gemini-2.0-flash`, `llama-3.3-70b-versatile`; model name user-editable; "Test key" button verifies keys.
- Setup start requires resume text + target role; JD optional. Interview rate limit: (numQuestions+2) × 3.
- Voice I/O via Web Speech API only; voice settings persisted; spoken seconds per answer collected in App for results.
- Self-listen prevention: recognition force-stopped and mic disabled while interviewer thinks/speaks.
- Speech metrics computed from voice-answer transcripts only; stored for results/PDF (print flow); "Retry" reruns same setup.
- Body language: MediaPipe Tasks Vision (`@mediapipe/tasks-vision`) fully in-browser, optional — interview works without camera. Face Landmarker (iris + blendshapes) → eye contact (iris position + head yaw/pitch), fidgeting, blink rate, smile/expressiveness, brow tension. Pose Landmarker → shoulder tilt, slouching, distance from camera. Sampling ~7 fps; data aggregated across the interview; posture frames tracked even when face is temporarily undetected.
- Camera lifecycle bug fixed: stopping logic no longer tied to a per-render object; camera auto-starts when the setting is already enabled.
- PDF report includes speech and body language metrics.

## Open questions & assumptions

- End-to-end interview and voice flows only compile-verified; needs real-browser testing (mic permissions, camera consent, voice list, recognition accuracy, MediaPipe model load) in Chrome/Edge.
- Avatar intended for later 3D replacement; emotion/status props should carry over.
- Scorecard rubric wording is implementation-defined; may need tuning on real model output.
- Body language heuristics (thresholds for slouching, eye contact, blink rate) are first-pass estimates; likely need calibration after real-session testing.