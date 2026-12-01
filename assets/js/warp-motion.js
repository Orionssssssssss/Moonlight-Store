// Ring geometry and timing adapted from Warp Carousel by Louis Studios.
export const focalLength = 734.103;
export const cardWidth = 256;

const shoulder = 0.46401;
const hinge = 0.74999;
const halfWidth = cardWidth / 2;
const shoulderX = 165.774;
const shoulderDepth = 35.354;
const shoulderYaw = 1.44638;
const sideX = 204.525;
const sideDepth = 355.405;
const sideSpeed = 203.134;
const shoulderXPower = 1.31454;
const shoulderYawPower = 1.10948;
const xTangent = (shoulderX + halfWidth) * shoulderXPower / shoulder;
const depthTangent = shoulderDepth * 4 / shoulder;
const yawTangent = shoulderYaw * shoulderYawPower / shoulder;

function interpolate(from, to, startSpeed, endSpeed, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * from + (-2 * t3 + 3 * t2) * to
    + (t3 - 2 * t2 + t) * startSpeed + (t3 - t2) * endSpeed;
}

// The card turns around its outside edge as it leaves the front plane.
export function ringPose(offset) {
  const adjusted = Math.abs(offset) < 1 ? offset - .01087 * Math.sin(Math.PI * offset) ** 2 : offset;
  const direction = adjusted < 0 ? -1 : 1;
  const distance = Math.abs(adjusted);
  if (distance <= shoulder) {
    const t = distance / shoulder;
    const x = -halfWidth + (shoulderX + halfWidth) * t ** shoulderXPower;
    const depth = shoulderDepth * t ** 4;
    const yaw = shoulderYaw * t ** shoulderYawPower;
    return { x: direction * (x + halfWidth * Math.cos(yaw)), depth: depth + halfWidth * Math.sin(yaw), yaw: direction * yaw };
  }

  let x;
  let depth;
  if (distance <= hinge) {
    const span = hinge - shoulder;
    const t = (distance - shoulder) / span;
    x = interpolate(shoulderX + cardWidth * Math.cos(shoulderYaw), sideX,
      span * (xTangent - cardWidth * Math.sin(shoulderYaw) * yawTangent) * .69311, span * sideSpeed * .04614, t);
    depth = interpolate(shoulderDepth + cardWidth * Math.sin(shoulderYaw), sideDepth,
      span * (depthTangent + cardWidth * Math.cos(shoulderYaw) * yawTangent) * .69311, 0, t);
  } else {
    const t = distance - hinge;
    x = sideX + sideSpeed * t + 229.260 * t * t;
    depth = sideDepth;
  }
  const end = (direction < 0 ? 1.07139 : 1.01828) - shoulder;
  const t = Math.min(1, (distance - shoulder) / end);
  const yaw = interpolate(shoulderYaw, Math.PI, end * yawTangent * (direction < 0 ? 1.00920 : .99129), 0, t);
  return { x: direction * (x - halfWidth * Math.cos(yaw)), depth: depth - halfWidth * Math.sin(yaw), yaw: direction * yaw };
}

const frames = [0, 3, 6, 8, 10, 11, 12, 13, 14, 16, 18, 21, 25, 30, 36, 45, 55, 70, 88, 110];
const turns = [0, .02175, .12069, .22549, .35493, .43254, .51436, .5952, .6751, .83199, .9709, 1.12669, 1.27958, 1.40975, 1.53561, 1.68385, 1.79183, 1.89191, 1.95233, 2];
const lengths = frames.slice(1).map((frame, i) => frame - frames[i]);
const velocities = lengths.map((length, i) => (turns[i + 1] - turns[i]) / length);
const slopes = frames.map((_, i) => {
  if (!i || i === frames.length - 1) return (velocities[0] + velocities.at(-1)) / 2;
  const left = lengths[i - 1];
  const right = lengths[i];
  const weightA = 2 * right + left;
  const weightB = right + 2 * left;
  return (weightA + weightB) / (weightA / velocities[i - 1] + weightB / velocities[i]);
});

export function warpProgress(progress) {
  if (progress >= 1) return 1;
  const frame = progress * 110;
  const index = frames.findIndex((value, i) => i > 0 && frame < value) - 1;
  const length = lengths[index];
  return interpolate(turns[index], turns[index + 1], length * slopes[index], length * slopes[index + 1],
    (frame - frames[index]) / length) / 2;
}
