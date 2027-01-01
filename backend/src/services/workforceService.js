const Worker = require('../models/Worker');
const Complaint = require('../models/Complaint');

/**
 * Calculates the Haversine distance between two points in km.
 */
function calculateDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Radius of the earth in km
  const dLat = deg2rad(lat2 - lat1);
  const dLon = deg2rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function deg2rad(deg) {
  return deg * (Math.PI / 180);
}

/**
 * Finds the best worker for a given complaint based on:
 * 1. Status (must be 'available')
 * 2. Ward (must match complaint ward if set)
 * 3. Distance (nearer is better via Haversine formula)
 * 4. Load (fewer assigned tasks is better)
 */
async function findBestWorker(complaint) {
  if (!complaint?.location?.coordinates) return null;
  const [lng, lat] = complaint.location.coordinates;
  const wardId = complaint.wardId;

  const filter = { status: 'available' };
  if (wardId) filter.wardId = wardId;

  const availableWorkers = await Worker.find(filter).lean();
  if (!availableWorkers.length) return null;

  const candidates = availableWorkers.map(worker => {
    const [wLng, wLat] = worker.currentLocation?.coordinates || [0, 0];
    const distance = calculateDistance(lat, lng, wLat, wLng);
    const currentLoad = (worker.assignedTasks || []).length;
    
    // Transparent scoring formula: (Distance in KM * 10) + (Assigned tasks * 5)
    // Lower score indicates higher assignment priority.
    const score = Number(((distance * 10) + (currentLoad * 5)).toFixed(2));
    const reason = `Available worker with low load (${currentLoad} tasks, ${distance.toFixed(2)}km away)`;

    return { ...worker, distance, score, reason };
  });

  candidates.sort((a, b) => a.score - b.score);
  return candidates[0];
}

/**
 * Assigns a worker to an open complaint and keeps both records in step.
 * Returns null when no open complaint matches, which also stops two staff
 * members from assigning the same closed complaint.
 */
async function assignWorker({ filter, workerId, assignedBy, notes }) {
  const current = await Complaint.findOne({ ...filter, status: { $nin: ['resolved', 'rejected'] } }).select('_id').lean();
  if (!current) return null;

  await releaseWorkers(current._id); // reassignment frees the previous worker
  const complaint = await Complaint.findOneAndUpdate(
    { _id: current._id, status: { $nin: ['resolved', 'rejected'] } },
    {
      $set: { status: 'assigned' },
      $push: { assignments: { workerId, assignedBy, notes: notes || undefined } },
    },
    { returnDocument: 'after' }
  );
  if (!complaint) return null;
  await Worker.updateOne(
    { _id: workerId },
    { $set: { status: 'busy', lastActiveAt: new Date() }, $addToSet: { assignedTasks: complaint._id } }
  );
  return complaint;
}

/** Takes a finished (or reassigned) complaint off its workers and frees those with nothing left. */
async function releaseWorkers(complaintId, { completed = false } = {}) {
  const workers = await Worker.find({ assignedTasks: complaintId }).select('_id').lean();
  if (!workers.length) return;
  const ids = workers.map(w => w._id);
  await Worker.updateMany(
    { _id: { $in: ids } },
    { $pull: { assignedTasks: complaintId }, ...(completed ? { $inc: { tasksCompleted: 1 } } : {}) }
  );
  await Worker.updateMany({ _id: { $in: ids }, status: 'busy', assignedTasks: { $size: 0 } }, { $set: { status: 'available' } });
  await Complaint.updateOne(
    { _id: complaintId },
    { $set: { 'assignments.$[open].status': completed ? 'completed' : 'reassigned', ...(completed ? { 'assignments.$[open].completedAt': new Date() } : {}) } },
    { arrayFilters: [{ 'open.status': { $in: ['assigned', 'accepted', 'in_progress'] } }] }
  );
}

module.exports = {
  assignWorker,
  releaseWorkers,
  calculateDistance,
  findBestWorker,
};
