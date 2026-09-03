/**
 * seed-demo.js — Run AFTER seed.js
 * Creates a demo user with 4 weeks of workout history, PRs, and coach data.
 *
 * Credentials:
 *   Email:    demo@kyniva.com
 *   Password: Demo1234!
 */

import 'dotenv/config';
import mongoose from 'mongoose';
import { hash } from 'bcryptjs';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';
import Exercise from '../models/Exercise.js';
import WorkoutPlan from '../models/WorkoutPlan.js';
import PlanEnrollment from '../models/PlanEnrollment.js';
import WorkoutSession from '../models/WorkoutSession.js';
import PersonalBest from '../models/PersonalBest.js';
import CoachRecommendation from '../models/CoachRecommendation.js';

const DEMO_EMAIL = 'demo@kyniva.com';
const DEMO_PASSWORD = 'Demo1234!';

function daysAgo(n, hourOffset = 0) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(9 + hourOffset, 0, 0, 0);
  return d;
}

function weekStart(date = new Date()) {
  const d = new Date(date);
  d.setDate(d.getDate() - d.getDay());
  d.setHours(0, 0, 0, 0);
  return d;
}

let seqBase = Date.now();
const nextSeq = () => ++seqBase;

// ── Weight progressions (kg) for weeks 1-4 ──────────────────────────────────
const WEIGHT = {
  'barbell-squat':       [50, 55, 57.5, 62.5],
  'romanian-deadlift':   [40, 42.5, 45, 47.5],
  'leg-press':           [80, 85, 90, 95],
  'hip-thrust':          [50, 52.5, 55, 57.5],
  'walking-lunge':       [12, 14, 15, 17.5],
  'barbell-bench-press': [37.5, 40, 42.5, 47.5],
  'barbell-row':         [42.5, 45, 47.5, 52.5],
  'overhead-press':      [22.5, 25, 27.5, 30],
  'dumbbell-lateral-raise': [7, 8, 8, 10],
  'dumbbell-curl':       [9, 10, 10, 12.5],
  'goblet-squat':        [16, 18, 18, 20],
  'lat-pulldown':        [32.5, 35, 37.5, 42.5],
  'dumbbell-row':        [18, 20, 22.5, 25],
  'face-pull':           [12.5, 15, 15, 17.5],
  'cable-crunch':        [20, 22.5, 22.5, 25],
  'calf-raise':          [30, 32.5, 35, 40],
  'push-up':             [null, null, null, null],
  'plank':               [null, null, null, null],
  'dead-bug':            [null, null, null, null],
};

const RPE_BY_WEEK = [6, 7, 7, 8];

function makeSets(slug, weekIdx, plannedSets, repsMin, repsMax) {
  const baseWeight = WEIGHT[slug]?.[weekIdx] ?? null;
  const rpe = RPE_BY_WEEK[weekIdx];
  return Array.from({ length: plannedSets }, (_, i) => ({
    setNumber: i + 1,
    weightKg: baseWeight,
    reps: Math.floor(Math.random() * (repsMax - repsMin + 1)) + repsMin,
    rpe: i === plannedSets - 1 ? rpe + 1 : rpe,
    isWarmup: false,
    isPR: false,
    completedAt: new Date(),
    clientSeq: nextSeq(),
  }));
}

// ── Session templates ─────────────────────────────────────────────────────────
const LOWER = [
  { slug: 'barbell-squat',        sets: 3, repsMin: 8,  repsMax: 10 },
  { slug: 'romanian-deadlift',    sets: 3, repsMin: 10, repsMax: 12 },
  { slug: 'leg-press',            sets: 3, repsMin: 10, repsMax: 12 },
  { slug: 'hip-thrust',           sets: 3, repsMin: 12, repsMax: 15 },
  { slug: 'walking-lunge',        sets: 2, repsMin: 10, repsMax: 12 },
  { slug: 'calf-raise',           sets: 3, repsMin: 15, repsMax: 20 },
];

const UPPER = [
  { slug: 'barbell-bench-press',  sets: 3, repsMin: 8,  repsMax: 10 },
  { slug: 'barbell-row',          sets: 3, repsMin: 8,  repsMax: 10 },
  { slug: 'overhead-press',       sets: 3, repsMin: 8,  repsMax: 12 },
  { slug: 'lat-pulldown',         sets: 3, repsMin: 10, repsMax: 12 },
  { slug: 'face-pull',            sets: 3, repsMin: 15, repsMax: 20 },
  { slug: 'dumbbell-lateral-raise', sets: 3, repsMin: 12, repsMax: 15 },
  { slug: 'dumbbell-curl',        sets: 3, repsMin: 10, repsMax: 12 },
];

const FULL = [
  { slug: 'goblet-squat',         sets: 3, repsMin: 10, repsMax: 12 },
  { slug: 'dumbbell-row',         sets: 3, repsMin: 10, repsMax: 12 },
  { slug: 'push-up',              sets: 3, repsMin: 10, repsMax: 15 },
  { slug: 'cable-crunch',         sets: 3, repsMin: 12, repsMax: 15 },
  { slug: 'dead-bug',             sets: 3, repsMin: 10, repsMax: 12 },
  { slug: 'plank',                sets: 3, repsMin: 30, repsMax: 45 },
];

// 4 weeks × 3 sessions = 12 sessions (Mon/Wed/Fri)
const SESSION_SCHEDULE = [
  // week 1 (4 weeks ago)
  { daysAgo: 27, type: LOWER, weekIdx: 0, planWeek: 1 },
  { daysAgo: 25, type: UPPER, weekIdx: 0, planWeek: 1 },
  { daysAgo: 23, type: FULL,  weekIdx: 0, planWeek: 1 },
  // week 2
  { daysAgo: 20, type: LOWER, weekIdx: 1, planWeek: 2 },
  { daysAgo: 18, type: UPPER, weekIdx: 1, planWeek: 2 },
  { daysAgo: 16, type: FULL,  weekIdx: 1, planWeek: 2 },
  // week 3
  { daysAgo: 13, type: LOWER, weekIdx: 2, planWeek: 3 },
  { daysAgo: 11, type: UPPER, weekIdx: 2, planWeek: 3 },
  { daysAgo: 9,  type: FULL,  weekIdx: 2, planWeek: 3 },
  // week 4 (most recent)
  { daysAgo: 6,  type: LOWER, weekIdx: 3, planWeek: 4 },
  { daysAgo: 4,  type: UPPER, weekIdx: 3, planWeek: 4 },
  { daysAgo: 2,  type: FULL,  weekIdx: 3, planWeek: 4 },
];

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  await connectDB();
  console.log('\n🌱  Seeding demo data…\n');

  // Require exercises + plan to already exist
  const plan = await WorkoutPlan.findOne({}).lean();
  if (!plan) {
    console.error('❌  Run `node src/scripts/seed.js` first to create exercises and plans.');
    process.exit(1);
  }

  const allSlugs = [...new Set([...LOWER, ...UPPER, ...FULL].map(t => t.slug))];
  const exercises = await Exercise.find({ slug: { $in: allSlugs } }).lean();
  const exMap = Object.fromEntries(exercises.map(e => [e.slug, e]));

  const missing = allSlugs.filter(s => !exMap[s]);
  if (missing.length) console.warn('⚠️  Missing exercises (will skip):', missing.join(', '));

  // ── User ───────────────────────────────────────────────────────────────────
  await User.deleteOne({ email: DEMO_EMAIL });

  const user = await User.create({
    email: DEMO_EMAIL,
    name: 'Alex Turner',
    passwordHash: await hash(DEMO_PASSWORD, 10),
    profile: {
      goal: 'build_muscle',
      experienceLevel: 'beginner',
      equipment: ['barbell', 'dumbbell', 'cable', 'machine'],
      avoidAreas: [],
      heightCm: 178,
      weightKg: 76,
      dateOfBirth: new Date('1998-05-15'),
      profileComplete: true,
    },
    subscription: { tier: 'free' },
    lastLoginAt: new Date(),
  });
  console.log('✅  User created');

  // ── Enrollment ─────────────────────────────────────────────────────────────
  await PlanEnrollment.deleteMany({ userId: user._id });
  const enrollment = await PlanEnrollment.create({
    userId: user._id,
    planId: plan._id,
    startDate: daysAgo(27),
    currentWeek: 4,
    status: 'active',
  });
  console.log('✅  Plan enrollment created');

  // ── Sessions ───────────────────────────────────────────────────────────────
  await WorkoutSession.deleteMany({ userId: user._id });

  const createdSessions = [];
  for (const sched of SESSION_SCHEDULE) {
    const startedAt = daysAgo(sched.daysAgo, Math.floor(Math.random() * 6));
    const durationSec = 2700 + Math.floor(Math.random() * 1800); // 45–75 min
    const completedAt = new Date(startedAt.getTime() + durationSec * 1000);

    const exerciseDocs = sched.type
      .filter(t => exMap[t.slug])
      .map((t, orderIndex) => ({
        exerciseId: exMap[t.slug]._id,
        orderIndex,
        plannedSets: t.sets,
        plannedRepsMin: t.repsMin,
        plannedRepsMax: t.repsMax,
        plannedRestSec: 90,
        substitutedFor: null,
        sets: makeSets(t.slug, sched.weekIdx, t.sets, t.repsMin, t.repsMax),
      }));

    const session = await WorkoutSession.create({
      userId: user._id,
      planId: plan._id,
      enrollmentId: enrollment._id,
      planWeek: sched.planWeek,
      state: 'SYNC_QUEUED',
      checkpoint: { exerciseIndex: 0, setIndex: 0, restEndsAt: null, lastStateAt: null },
      exercises: exerciseDocs,
      notes: '',
      startedAt,
      completedAt,
      durationSec,
      clientCreatedAt: startedAt,
      syncedAt: completedAt,
    });

    createdSessions.push(session);
  }
  console.log(`✅  ${createdSessions.length} sessions created`);

  // ── Personal bests ─────────────────────────────────────────────────────────
  await PersonalBest.deleteMany({ userId: user._id });

  const prDefs = [
    { slug: 'barbell-squat',        reps: 8,  weightKg: 62.5, sessionIdx: 9  },
    { slug: 'barbell-squat',        reps: 5,  weightKg: 67.5, sessionIdx: 9  },
    { slug: 'barbell-bench-press',  reps: 8,  weightKg: 47.5, sessionIdx: 10 },
    { slug: 'barbell-bench-press',  reps: 5,  weightKg: 52.5, sessionIdx: 10 },
    { slug: 'barbell-row',          reps: 8,  weightKg: 52.5, sessionIdx: 10 },
    { slug: 'romanian-deadlift',    reps: 10, weightKg: 47.5, sessionIdx: 9  },
    { slug: 'overhead-press',       reps: 8,  weightKg: 30,   sessionIdx: 10 },
    { slug: 'leg-press',            reps: 10, weightKg: 95,   sessionIdx: 9  },
    { slug: 'lat-pulldown',         reps: 10, weightKg: 42.5, sessionIdx: 10 },
    { slug: 'hip-thrust',           reps: 12, weightKg: 57.5, sessionIdx: 9  },
    { slug: 'dumbbell-row',         reps: 10, weightKg: 25,   sessionIdx: 11 },
    { slug: 'dumbbell-curl',        reps: 10, weightKg: 12.5, sessionIdx: 10 },
  ];

  for (const pr of prDefs) {
    if (!exMap[pr.slug]) continue;
    const session = createdSessions[pr.sessionIdx];
    try {
      await PersonalBest.create({
        userId: user._id,
        exerciseId: exMap[pr.slug]._id,
        reps: pr.reps,
        weightKg: pr.weightKg,
        sessionId: session._id,
        setId: new mongoose.Types.ObjectId(),
        achievedAt: session.completedAt,
      });
    } catch {
      // Skip duplicate reps/exercise combos
    }
  }
  console.log('✅  Personal bests created');

  // ── Coach recommendations ──────────────────────────────────────────────────
  await CoachRecommendation.deleteMany({ userId: user._id });

  // Last week
  const lastWeekStart = new Date();
  lastWeekStart.setDate(lastWeekStart.getDate() - 7 - lastWeekStart.getDay());
  lastWeekStart.setHours(0, 0, 0, 0);

  await CoachRecommendation.create({
    userId: user._id,
    weekStart: lastWeekStart,
    inputSummary: {
      sessionsCompleted: 3,
      totalVolumeKg: 7820,
      avgRpe: 7.0,
      missedDays: 0,
      newPRs: [
        { exerciseName: 'Barbell Squat',        reps: 8, weightKg: 57.5 },
        { exerciseName: 'Romanian Deadlift',    reps: 10, weightKg: 45 },
      ],
    },
    recommendations: [
      {
        type: 'increase_weight',
        title: 'Ready to progress on squat',
        body: 'You hit 3 clean sets at 57.5kg with RPE 7. Add 2.5kg next session — you have the strength for it. Keep the same rep range and brace hard before each descent.',
        exerciseId: exMap['barbell-squat']?._id ?? null,
      },
      {
        type: 'form_focus',
        title: 'Tighten your upper back on rows',
        body: 'Your row volume is up but retract your shoulder blades before each pull. This engages the lats more effectively and keeps your lower back safe as weights increase.',
        exerciseId: exMap['barbell-row']?._id ?? null,
      },
      {
        type: 'custom',
        title: 'Perfect week — 3 sessions hit',
        body: 'Zero missed sessions and 2 new PRs. Your consistency is your biggest asset right now. Keep fuelling well — aim for 1.8g protein per kg bodyweight to support recovery.',
        exerciseId: null,
      },
    ],
    model: 'llama-3.3-70b-versatile',
    generatedAt: new Date(lastWeekStart.getTime() + 7 * 24 * 60 * 60 * 1000 - 1000),
  });

  // This week
  await CoachRecommendation.create({
    userId: user._id,
    weekStart: weekStart(),
    inputSummary: {
      sessionsCompleted: 3,
      totalVolumeKg: 8650,
      avgRpe: 7.8,
      missedDays: 0,
      newPRs: [
        { exerciseName: 'Barbell Squat',        reps: 8, weightKg: 62.5 },
        { exerciseName: 'Barbell Bench Press',  reps: 8, weightKg: 47.5 },
        { exerciseName: 'Barbell Row',          reps: 8, weightKg: 52.5 },
      ],
    },
    recommendations: [
      {
        type: 'increase_weight',
        title: 'Add weight to bench press',
        body: 'Three solid sets at 47.5kg — RPE 8 on the last set tells you you\'re close to your limit at this rep range. Attempt 50kg next session. Make sure your arch is consistent and feet are flat on the floor.',
        exerciseId: exMap['barbell-bench-press']?._id ?? null,
      },
      {
        type: 'rest',
        title: 'Take an extra rest day if needed',
        body: 'RPE averaged 7.8 this week — higher than previous weeks. Your body is adapting to the increased loads. If you feel overly fatigued on Friday, take that session easy or do a light walk instead.',
        exerciseId: null,
      },
      {
        type: 'custom',
        title: 'Strong week — 3 PRs set',
        body: 'You set a PR on all three of your main lifts this week. That\'s rare and shows you\'re in a great adaptation window. Continue with week 5 of the programme without modification — trust the process.',
        exerciseId: null,
      },
    ],
    model: 'llama-3.3-70b-versatile',
    generatedAt: new Date(),
  });

  console.log('✅  Coach recommendations created');

  // ── Summary ────────────────────────────────────────────────────────────────
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  🎉  Demo data seeded!');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`  📧  Email:      ${DEMO_EMAIL}`);
  console.log(`  🔑  Password:   ${DEMO_PASSWORD}`);
  console.log(`  👤  Name:       Alex Turner`);
  console.log(`  📅  Plan:       ${plan.name} — Week 4 of ${plan.durationWeeks}`);
  console.log(`  💪  Sessions:   ${createdSessions.length} completed (4 weeks)`);
  console.log(`  🏆  PRs:        ${prDefs.length} personal bests`);
  console.log(`  ✦   Coach:      2 weekly recommendations`);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  await mongoose.disconnect();
}

main().catch(err => {
  console.error('❌', err.message);
  process.exit(1);
});
