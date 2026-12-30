import type {ReactNode} from "react";
export function Policy({title,children}:{title:string;children:ReactNode}){
 const name=process.env.POLICY_OPERATOR?.trim(),contact=process.env.POLICY_CONTACT_EMAIL?.trim();
 const ready=process.env.POLICY_PUBLISHED==="true"&&!!name&&!!contact&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
 return <main className="policy-page"><nav><a href="/dashboard">YTB Manager</a><a href="/privacy">Quyền riêng tư</a><a href="/terms">Điều khoản</a></nav><h1>{title}</h1>
 {!ready&&<aside role="status" className="policy-draft"><strong>Bản nháp nội bộ — chưa phát hành chính thức.</strong><p>Cần xác nhận đơn vị vận hành, email liên hệ và nội dung trước khi phát hành. Không dùng bản này để nộp xét duyệt ứng dụng.</p></aside>}
 {ready&&<p>Đơn vị vận hành: {name}. Phiên bản ngày 30/12/2026.</p>}
 {children}
 <h2>Liên hệ và yêu cầu hỗ trợ</h2>{ready?<p>Gửi yêu cầu truy cập, xóa dữ liệu hoặc câu hỏi tới <a href={"mailto:"+contact}>{contact}</a>.</p>:<p>Liên hệ quản trị viên đã cấp tài khoản cho bạn. Email công khai sẽ được bổ sung trước khi phát hành.</p>}
 </main>;
}
