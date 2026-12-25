export function validateMasks(masks = []) {
  if (
    !Array.isArray(masks) ||
    masks.some(
      (s) =>
        !s ||
        !Number.isFinite(s.width) ||
        s.width <= 0 ||
        s.width > 50 ||
        !Array.isArray(s.points) ||
        !s.points.length ||
        s.points.some(
          (p) =>
            !Array.isArray(p) ||
            p.length !== 2 ||
            p.some((v) => typeof v !== 'number' || !Number.isFinite(v)),
        ),
    )
  )
    throw Error('無效線條遮罩');
  return masks;
}
export function drawLineMasks(context, masks, x, y, scaleX, scaleY = scaleX) {
  context.save();
  context.setTransform(scaleX, 0, 0, scaleY, -x * scaleX, -y * scaleY);
  context.strokeStyle = 'white';
  context.fillStyle = 'white';
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const stroke of masks || []) {
    context.lineWidth = stroke.width;
    context.beginPath();
    stroke.points.forEach((p, i) => {
      if (i) context.lineTo(...p);
      else context.moveTo(...p);
    });
    context.stroke();
    if (stroke.points.length === 1) {
      context.beginPath();
      context.arc(...stroke.points[0], stroke.width / 2, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.restore();
}
