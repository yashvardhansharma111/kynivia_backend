import OpenAI from 'openai';
import WorkoutSession from '../models/WorkoutSession.js';
import PersonalBest from '../models/PersonalBest.js';
import CoachRecommendation from '../models/CoachRecommendation.js';
import PlanEnrollment from '../models/PlanEnrollment.js';

const MODEL = process.env.OPENAI_MODEL || 'qwen/qwen3.8-27b';

function getWeekStart(date = new Date()) {
  const d = new Date(date);
  d.setDate(d.getDate() - d.getDay());
  d.setHours(0, 0, 0, 0);
  return d;
}

async function buildInputSummary(userId, weekStart) {
  const weekEnd = new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000);

  const sessions = await WorkoutSession.find({
    userId,
    state: { $in: ['COMPLETE', 'SYNC_QUEUED'] },
    completedAt: { $gte: weekStart, $lt: weekEnd },
  }).lean();

  let totalVolumeKg = 0;
  let rpeSum = 0;
  let rpeCount = 0;

  for (const session of sessions) {
    for (const exercise of session.exercises) {
      for (const set of exercise.sets) {
        if (!set.isWarmup && set.weightKg) {
          totalVolumeKg += set.weightKg * set.reps;
        }
        if (set.rpe) { rpeSum += set.rpe; rpeCount++; }
      }
    }
  }

  const newPRs = await PersonalBest.find({ userId, achievedAt: { $gte: weekStart, $lt: weekEnd } })
    .populate('exerciseId', 'name')
    .lean();

  return {
    sessionsCompleted: sessions.length,
    totalVolumeKg: Math.round(totalVolumeKg),
    avgRpe: rpeCount ? Math.round((rpeSum / rpeCount) * 10) / 10 : null,
    missedDays: Math.max(0, 3 - sessions.length),
    newPRs: newPRs.map((pr) => ({
      exerciseId: pr.exerciseId?._id?.toString(),
      exerciseName: pr.exerciseId?.name,
      reps: pr.reps,
      weightKg: pr.weightKg,
    })),
  };
}

async function generateWithAI(inputSummary) {
  if (!process.env.OPENAI_API_KEY) {
    return [
      {
        type: 'custom',
        title: 'Keep it consistent',
        body: `You completed ${inputSummary.sessionsCompleted} sessions this week. Stay consistent and progressive.`,
        exerciseId: null,
      },
    ];
  }

  const client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    baseURL: process.env.OPENAI_BASE_URL || 'https://api.groq.com/openai/v1',
  });

  const prompt = `You are a professional fitness coach for KYNIVA, a beginner gym app. Analyze this week's training data and return personalized recommendations.

Training summary:
- Sessions completed: ${inputSummary.sessionsCompleted}
- Total volume lifted: ${inputSummary.totalVolumeKg} kg
- Average RPE: ${inputSummary.avgRpe ?? 'not tracked'}
- Missed planned days: ${inputSummary.missedDays}
- New personal records: ${inputSummary.newPRs.length > 0 ? inputSummary.newPRs.map((pr) => `${pr.exerciseName} ${pr.reps}×${pr.weightKg}kg`).join(', ') : 'none'}

Return ONLY a raw JSON array of 2-3 recommendation objects with no markdown, no code fences, no explanation. Each object must have:
- type: one of "increase_weight", "deload", "add_session", "rest", "form_focus", "custom"
- title: short title (max 8 words)
- body: actionable advice (2-3 sentences, beginner-friendly)

Example output: [{"type":"increase_weight","title":"Time to add weight","body":"Your RPE has been low this week..."}]`;

  let parsed;
  try {
    const response = await client.chat.completions.create({
      model: MODEL,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 700,
      temperature: 0.7,
    });

    const raw = response.choices[0]?.message?.content || '[]';
    // Strip markdown code fences if model wraps output
    const cleaned = raw.replace(/^```(?:json)?\n?/i, '').replace(/\n?```$/i, '').trim();
    const obj = JSON.parse(cleaned);
    parsed = Array.isArray(obj) ? obj : obj.recommendations || [];
  } catch (apiErr) {
    console.error('[coach] AI API error:', apiErr?.message ?? apiErr);
    parsed = [
      {
        type: 'custom',
        title: 'Keep showing up',
        body: `You completed ${inputSummary.sessionsCompleted} session${inputSummary.sessionsCompleted !== 1 ? 's' : ''} this week — consistency is the foundation of progress. Focus on nailing your form and staying within your planned sets and reps.`,
        exerciseId: null,
      },
    ];
  }

  return parsed.map((r) => ({
    type: r.type || 'custom',
    title: r.title || '',
    body: r.body || '',
    exerciseId: r.exerciseId || null,
  }));
}

export async function chatWithCoach(req, res, next) {
  try {
    const { message, history = [] } = req.body;
    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'message is required' });
    }

    const FALLBACK = "Keep focusing on consistency and good form — that's how real progress happens. If you have a specific question, try asking again!";

    // Build workout context from user's current enrollment
    let workoutContext = '';
    try {
      const today = new Date();
      const dayOfWeek = today.getDay();
      const enrollment = await PlanEnrollment.findOne({
        userId: req.user.userId,
        status: 'active',
      }).populate({
        path: 'planId',
        populate: { path: 'schedule.exercises.exerciseId', select: 'name' },
      }).lean();

      if (enrollment) {
        const todayPlan = enrollment.planId?.schedule?.find(
          d => d.weekNumber === enrollment.currentWeek && d.dayOfWeek === dayOfWeek,
        );
        if (todayPlan && !todayPlan.isRestDay) {
          const exList = todayPlan.exercises
            .map(e => `${e.exerciseId?.name || 'Exercise'} — ${e.sets} sets × ${e.repsMin}-${e.repsMax} reps, ${e.restSeconds}s rest`)
            .join('\n  ');
          workoutContext = `\n\nUser's plan: ${enrollment.planId.name} (Week ${enrollment.currentWeek})\nToday's workout: ${todayPlan.dayLabel || 'Workout'}\nExercises:\n  ${exList}`;
        } else if (todayPlan?.isRestDay) {
          workoutContext = `\n\nUser's plan: ${enrollment.planId.name} (Week ${enrollment.currentWeek})\nToday is a rest day.`;
        }
      }

      // Recent PRs for context
      const recentPRs = await PersonalBest.find({ userId: req.user.userId })
        .sort({ achievedAt: -1 }).limit(3).populate('exerciseId', 'name').lean();
      if (recentPRs.length > 0) {
        workoutContext += `\nRecent PRs: ${recentPRs.map(pr => `${pr.exerciseId?.name} ${pr.reps}×${pr.weightKg}kg`).join(', ')}`;
      }
    } catch {
      // context is optional — proceed without it
    }

    if (!process.env.OPENAI_API_KEY) {
      return res.json({ reply: FALLBACK });
    }

    const client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      baseURL: process.env.OPENAI_BASE_URL || 'https://api.groq.com/openai/v1',
    });

    const systemPrompt = `You are KYNIVA Coach — a friendly, expert fitness coach inside the KYNIVA gym app for beginners. Help users with workout plans, exercise form, substitutions, recovery, and nutrition. Keep responses concise and practical. Use numbered lists for step-by-step advice. Be encouraging and specific. Never recommend anything unsafe.${workoutContext}`;

    // Build message array: system + prior history + current user message
    const msgs = [
      { role: 'system', content: systemPrompt },
      ...history.slice(-10).map(h => ({ role: h.role, content: h.content })),
      { role: 'user', content: message.trim() },
    ];

    let reply;
    try {
      const response = await client.chat.completions.create({
        model: MODEL,
        messages: msgs,
        max_tokens: 600,
        temperature: 0.7,
      });
      reply = response.choices[0]?.message?.content?.trim() || FALLBACK;
    } catch (apiErr) {
      console.error('[coach/chat] AI error:', apiErr?.message ?? apiErr);
      reply = FALLBACK;
    }

    res.json({ reply });
  } catch (err) {
    next(err);
  }
}

export async function getRecommendations(req, res, next) {
  try {
    const weekStart = getWeekStart();

    const existing = await CoachRecommendation.findOne({
      userId: req.user.userId,
      weekStart,
    }).sort({ generatedAt: -1 }).lean();

    if (existing) return res.json({ ...existing, stale: false });

    const latest = await CoachRecommendation.findOne({ userId: req.user.userId })
      .sort({ generatedAt: -1 }).lean();

    if (latest) return res.json({ ...latest, stale: true });

    res.status(404).json({ error: 'No recommendations yet. Generate one to get started.' });
  } catch (err) {
    next(err);
  }
}

export async function generateRecommendations(req, res, next) {
  try {
    const weekStart = getWeekStart();
    const inputSummary = await buildInputSummary(req.user.userId, weekStart);
    const recommendations = await generateWithAI(inputSummary);

    const doc = await CoachRecommendation.create({
      userId: req.user.userId,
      weekStart,
      inputSummary,
      recommendations,
      model: MODEL,
      generatedAt: new Date(),
    });

    res.json({ ...doc.toObject(), stale: false });
  } catch (err) {
    next(err);
  }
}
