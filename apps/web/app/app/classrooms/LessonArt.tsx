/** Stable per course even when the list is filtered or sorted. */
export function LessonArt({ name }: { name: string }) {
  const palettes = [
    /宏观|经济学原理|环境|地理/,
    /数学|微积分|几何/,
    /城市|建筑|历史/,
    /概率|物理|化学/,
    /数据|统计|计算机/,
    /设计|艺术/,
  ];
  const index = palettes.findIndex((p) => p.test(name));
  const fallback = Array.from(name).reduce(
    (n, char) => (n * 31 + char.charCodeAt(0)) % palettes.length,
    0,
  );
  return (
    <span
      aria-hidden="true"
      className="lesson-art"
      data-art={index < 0 ? fallback : index}
    />
  );
}
