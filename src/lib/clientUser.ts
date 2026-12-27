import type { User } from "@/app/_types/User";

// 作った人のID を取り除いて、画面に渡せる形にする
export const toClientUser = ({ createdBy, ...user }: User) => {
  void createdBy;
  return user;
};
