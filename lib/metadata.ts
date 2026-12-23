export type Privacy = "private" | "unlisted" | "public";

export type Metadata = {
  title: string;
  description: string;
  tags: string[];
  privacy: Privacy;
  publishAt?: string;
  madeForKids: boolean;
  synthetic: boolean;
};

export const parseTags = (text: string) =>
  text.split(",").map((t) => t.trim()).filter(Boolean);

// YouTube tính cả dấu phẩy, và cặp ngoặc kép quanh tag có dấu cách.
const tagsLength = (tags: string[]) =>
  tags.reduce((n, t) => n + t.length + (t.includes(" ") ? 2 : 0), 0) +
  Math.max(tags.length - 1, 0);

/** Trả về danh sách lỗi; rỗng nghĩa là hợp lệ. */
export function validate(m: Metadata, now = Date.now()): string[] {
  const errors: string[] = [];
  if (!m.title.trim()) errors.push("Thiếu tiêu đề.");
  if (m.title.length > 100) errors.push("Tiêu đề dài quá 100 ký tự.");
  if (new TextEncoder().encode(m.description).length > 5000)
    errors.push("Mô tả dài quá 5000 byte.");
  if (/[<>]/.test(m.title + m.description))
    errors.push("Tiêu đề và mô tả không được chứa dấu < hoặc >.");
  if (tagsLength(m.tags) > 500) errors.push("Tổng độ dài tags quá 500 ký tự.");
  if (!["private", "unlisted", "public"].includes(m.privacy))
    errors.push("Chế độ hiển thị không hợp lệ.");
  if (typeof m.madeForKids !== "boolean")
    errors.push("Hãy chọn video có dành cho trẻ em hay không.");
  if (m.publishAt && !(Date.parse(m.publishAt) > now))
    errors.push("Giờ hẹn đăng phải ở tương lai.");
  return errors;
}

export function toResource(m: Metadata) {
  return {
    snippet: { title: m.title, description: m.description, tags: m.tags },
    status: {
      // Video hẹn giờ phải để riêng tư; YouTube tự công khai đúng giờ.
      privacyStatus: m.publishAt ? "private" : m.privacy,
      ...(m.publishAt ? { publishAt: new Date(m.publishAt).toISOString() } : {}),
      selfDeclaredMadeForKids: m.madeForKids,
      containsSyntheticMedia: m.synthetic,
    },
  };
}
