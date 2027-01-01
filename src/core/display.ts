export const sourceNames:Record<string,string>={"YouTube Data API":"YouTube · Dữ liệu công khai","YouTube Analytics API":"YouTube · Phân tích","YouTube Reporting API":"YouTube · Reach","youtube.data":"YouTube · Tổng tích lũy","youtube.analytics":"YouTube · Phân tích","youtube.reporting":"YouTube · Reach","tiktok.display":"TikTok","facebook.graph":"Facebook · Tổng tích lũy","facebook.video_insights":"Facebook · Phân tích video","manual.csv":"CSV nhập tay","preview.snapshot":"Dữ liệu mẫu"};
export const sourceName=(s:string)=>sourceNames[s]||"Nguồn khác";

export const entityName=(s:string)=>({channel:"Kênh",content:"Video"} as Record<string,string>)[s]||"Khác";
export const dimensionGroupName=(s:string)=>({country:"Quốc gia",deviceType:"Thiết bị",insightTrafficSourceType:"Nguồn lưu lượng",ageGroup:"Độ tuổi",gender:"Giới tính",elapsedVideoTimeRatio:"Tiến độ video",window_start:"Bắt đầu kỳ"} as Record<string,string>)[s]||(s?"Phân nhóm khác":"—");
export const jobName=(s:string)=>({done:"Hoàn tất",partial:"Chưa đầy đủ",queued:"Đang chờ",running:"Đang chạy",failed:"Thất bại",cancelled:"Đã hủy"} as Record<string,string>)[s]||"Chưa có thông tin";
