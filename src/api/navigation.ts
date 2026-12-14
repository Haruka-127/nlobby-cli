import type { ApiContext } from "./context.js";
import { readList } from "./list.js";
import type {
  NavigationMenuCategory,
  NotificationMessage,
  UserInterest,
  InterestWeight,
} from "../types.js";

export async function getMainNavigations(ctx: ApiContext) {
  return readList<NavigationMenuCategory>(
    await ctx.trpcClient.call("menu.findMainNavigations", {}),
    "menus",
  );
}

export async function getNotificationMessages(ctx: ApiContext) {
  return readList<NotificationMessage>(
    await ctx.trpcClient.call("notification.getMessages"),
    "messages",
  );
}

export async function getUserInterests(ctx: ApiContext, withIcon = false) {
  const endpoint = withIcon
    ? "interest.readInterestsWithIcon"
    : "interest.readInterests";
  return readList<UserInterest>(
    await ctx.trpcClient.call(endpoint),
    "interests",
  );
}

export async function getInterestWeights(ctx: ApiContext) {
  return readList<InterestWeight>(
    await ctx.trpcClient.call("interest.readWeights"),
    "weights",
  );
}
