import { redirect } from "next/navigation";

// 管理画面の入口は「設定」にまとめた。前のアドレスで来た人を送る
const Page = () => redirect("/settings");

export default Page;
