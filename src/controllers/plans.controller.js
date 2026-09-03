import WorkoutPlan from '../models/WorkoutPlan.js';
import PlanEnrollment from '../models/PlanEnrollment.js';
import User from '../models/User.js';

export async function listPlans(req, res, next) {
  try {
    const user = await User.findById(req.user.userId).select('profile').lean();
    const level = user?.profile?.experienceLevel;
    const goal = user?.profile?.goal;

    const filter = { isActive: true };
    if (level) filter.targetLevel = level;
    if (goal) filter.targetGoals = goal;

    const plans = await WorkoutPlan.find(filter)
      .select('-schedule')
      .lean();

    if (!plans.length) {
      const allPlans = await WorkoutPlan.find({ isActive: true }).select('-schedule').lean();
      return res.json(allPlans);
    }

    res.json(plans);
  } catch (err) {
    next(err);
  }
}

export async function getPlan(req, res, next) {
  try {
    const plan = await WorkoutPlan.findOne({ slug: req.params.slug, isActive: true })
      .populate('schedule.exercises.exerciseId', 'name slug thumbnailUrl animationUrl bodyPart muscleGroups equipment')
      .lean();

    if (!plan) return res.status(404).json({ error: 'Plan not found' });
    res.json(plan);
  } catch (err) {
    next(err);
  }
}

export async function enrollInPlan(req, res, next) {
  try {
    const plan = await WorkoutPlan.findOne({ slug: req.params.slug, isActive: true }).lean();
    if (!plan) return res.status(404).json({ error: 'Plan not found' });

    await PlanEnrollment.updateMany(
      { userId: req.user.userId, status: 'active' },
      { status: 'abandoned' },
    );

    const enrollment = await PlanEnrollment.create({
      userId: req.user.userId,
      planId: plan._id,
      startDate: new Date(),
      currentWeek: 1,
      status: 'active',
    });

    res.status(201).json(enrollment);
  } catch (err) {
    next(err);
  }
}

export async function getMyEnrollment(req, res, next) {
  try {
    const enrollment = await PlanEnrollment.findOne({ userId: req.user.userId, status: 'active' })
      .populate({
        path: 'planId',
        populate: { path: 'schedule.exercises.exerciseId', select: 'name slug thumbnailUrl animationUrl bodyPart equipment' },
      })
      .lean();

    if (!enrollment) return res.status(404).json({ error: 'No active enrollment' });

    const today = new Date().getDay();
    const plan = enrollment.planId;
    const todayWorkout = plan?.schedule?.find(
      (d) => d.weekNumber === enrollment.currentWeek && d.dayOfWeek === today,
    ) || null;

    res.json({ enrollment, todayWorkout });
  } catch (err) {
    next(err);
  }
}

export async function updateMyEnrollment(req, res, next) {
  try {
    const { status, currentWeek } = req.body;

    const enrollment = await PlanEnrollment.findOne({ userId: req.user.userId, status: 'active' });
    if (!enrollment) return res.status(404).json({ error: 'No active enrollment' });

    if (status) enrollment.status = status;
    if (currentWeek) enrollment.currentWeek = currentWeek;
    if (status === 'completed') enrollment.completedAt = new Date();

    await enrollment.save();
    res.json(enrollment);
  } catch (err) {
    next(err);
  }
}
