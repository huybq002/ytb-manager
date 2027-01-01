export type PlanGoal="discovery"|"retention"|"engagement";
const objectives:Record<PlanGoal,Record<string,string>>={
 discovery:{youtube:"Lượt hiển thị và CTR theo Reporting/Studio, lượt xem theo cùng nguồn",tiktok:"Lượt xem video từ Display API; kiểm tra reach trong Studio",facebook:"Lượt xem video; reach chỉ khi Insights cấp quyền"},
 retention:{youtube:"Thời lượng xem TB / tỷ lệ xem TB từ Analytics nếu có",tiktok:"Completion / watch time trong TikTok Studio nếu có; không thay bằng views",facebook:"Thời lượng xem TB từ Video Insights nếu có"},
 engagement:{youtube:"Lượt thích, bình luận và người đăng ký từ nguồn đã chọn",tiktok:"Lượt thích, bình luận, chia sẻ từ Display API",facebook:"Tương tác trong Meta Business Suite khi có quyền"}
};
export function contentPlan(platform:string,topic:string,start:string,horizon=7,goal:PlanGoal="discovery"){
 const long=platform==="youtube";
 const angles=["Mở đầu câu chuyện / vấn đề","Một chi tiết gây tò mò","Tình huống mới","Câu hỏi thường gặp","Cao trào hoặc hướng giải quyết","Một bài học / manh mối","Kết nối tập tiếp theo"];
 return Array.from({length:[7,30,90].includes(horizon)?horizon:7},(_,i)=>{const angle=angles[i%7],week=Math.floor(i/7)+1;return ({title:topic+(week>1?" · Tuần "+week:"")+": "+angle,scheduled_on:new Date(Date.parse(start)+i*86400000).toISOString().slice(0,10),note:(long&&[0,2,4].includes(i%7)?"Video dài 18–24 phút":long?"Short 35–50 giây":platform==="tiktok"?"Video dọc 35–60 giây":"Video ngắn 35–60 giây")+" · "+(i%2?"12:15":"19:30")+" (giờ thử nghiệm VN). Hook: nêu "+angle.toLowerCase()+" ngay đầu. CTA: xem nội dung liên quan. Đo 24h/72h/7d; KPI: "+(objectives[goal]?.[platform]||"Chỉ số có sẵn cùng nguồn")+". So sánh nội dung cùng tuổi; thiếu dữ liệu ≠ 0. Kiểm tra nội dung và quyền trước khi đăng."});});
}
