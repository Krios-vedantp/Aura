import { AuraApp } from "@/components/aura/aura-app";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getUsersAction } from "@/actions/user.actions";
import { getAuraBalanceAction, getCumulativeAuraAction, getAuraHistoryAction, getLeaderboardAction } from "@/actions/aura.actions";
import { getTasksAction } from "@/actions/task.actions";
import { getStoreItemsAction, getAllRedemptionsAction, getUserRedemptionsAction } from "@/actions/store.actions";
import { getTeamsAction, getKudosAction } from "@/actions/team.actions";
import { getUserNotificationsAction, getUserPreferencesAction } from "@/actions/notification.actions";
import { getDeliverySummaryAction, getDeliveriesAction } from "@/actions/observability.actions";
import { getActivityAction } from "@/actions/activity.actions";
import { getDashboardMetricsAction } from "@/actions/analytics.actions";

export default async function Home({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  // Resolve params first so we can use them in the login redirect URL
  const resolvedParams = searchParams ? await searchParams : {};
  const session = await getSession();

  if (!session) {
    const tab = resolvedParams?.tab ? `/?tab=${resolvedParams.tab}` : '/';
    redirect(`/login?redirect=${encodeURIComponent(tab)}`);
  }

  let rawTab = resolvedParams.tab || "home";

  let primaryRole = "Member";
  if (session.roles?.includes("SUPERADMIN")) {
    primaryRole = "Superadmin";
  } else if (session.roles?.includes("ADMIN")) {
    primaryRole = "Admin";
  }

  // Admin tabs (reviews, members, analytics, audit, deliveries) are restricted from Members.
  if (["reviews", "members", "analytics", "audit", "deliveries"].includes(rawTab) && primaryRole === "Member") {
    rawTab = "home";
  }

  // Recovery tab requires RECOVERY_OPERATOR explicit role
  const isRecoveryOperator = session.roles?.includes("RECOVERY_OPERATOR") || false;
  if (rawTab === "recovery" && !isRecoveryOperator) {
    rawTab = "home";
  }
  const initialTab = rawTab;

  const isAdmin = primaryRole === "Admin" || primaryRole === "Superadmin";

  // FIX 6: Parallelize all independent homepage requests to eliminate sequential async waterfall
  const [
    usersSettled,
    auraSettled,
    historySettled,
    cumulativeSettled,
    leaderboardSettled,
    tasksSettled,
    storeSettled,
    teamsSettled,
    kudosSettled,
    notifSettled,
    prefSettled,
    activitySettled,
    redemptionsSettled,
    deliverySummarySettled,
    deliveriesSettled,
    dashboardMetricsSettled,
  ] = await Promise.allSettled([
    getUsersAction(),
    getAuraBalanceAction(),
    getAuraHistoryAction(),
    getCumulativeAuraAction(),
    getLeaderboardAction(),
    getTasksAction(),
    getStoreItemsAction(),
    getTeamsAction(),
    getKudosAction(),
    getUserNotificationsAction(),
    getUserPreferencesAction(),
    getActivityAction(10),
    isAdmin ? getAllRedemptionsAction() : getUserRedemptionsAction(),
    isAdmin ? getDeliverySummaryAction() : Promise.resolve({ success: false, data: null }),
    isAdmin ? getDeliveriesAction({ page: 1, pageSize: 20 }) : Promise.resolve({ success: false, data: null }),
    isAdmin ? getDashboardMetricsAction() : Promise.resolve(null),
  ]);

  const usersRes = usersSettled.status === "fulfilled" ? usersSettled.value : { success: false, data: [] };
  const realUsers = usersRes.success && Array.isArray(usersRes.data) ? usersRes.data : [];

  const auraRes = auraSettled.status === "fulfilled" ? auraSettled.value : { success: false, data: 0 };
  const initialAuraBalance = auraRes.success && typeof auraRes.data === "number" ? auraRes.data : 0;

  const historyRes = historySettled.status === "fulfilled" ? historySettled.value : { success: false, data: [] };
  const initialHistory = historyRes.success && Array.isArray(historyRes.data) ? historyRes.data : [];

  const cumulativeRes = cumulativeSettled.status === "fulfilled" ? cumulativeSettled.value : { success: false, data: 0 };
  let initialCumulativeAura = 0;
  if (cumulativeRes.success && typeof cumulativeRes.data === "number") {
    initialCumulativeAura = cumulativeRes.data;
  } else if (Array.isArray(initialHistory)) {
    initialCumulativeAura = initialHistory
      .filter((tx: any) => tx.amount > 0)
      .reduce((sum: number, tx: any) => sum + (Number(tx.amount) || 0), 0);
  }

  const leaderboardRes = leaderboardSettled.status === "fulfilled" ? leaderboardSettled.value : { success: false, data: [] };
  const initialLeaderboard = leaderboardRes.success && Array.isArray(leaderboardRes.data) ? leaderboardRes.data : [];

  const tasksRes = tasksSettled.status === "fulfilled" ? tasksSettled.value : { success: false, data: [] };
  const initialTasks = tasksRes.success && Array.isArray(tasksRes.data) ? tasksRes.data : [];

  const storeRes = storeSettled.status === "fulfilled" ? storeSettled.value : { success: false, data: [] };
  const initialStoreItems = storeRes.success && Array.isArray(storeRes.data) ? storeRes.data : [];

  const teamsRes = teamsSettled.status === "fulfilled" ? teamsSettled.value : { success: false, data: [] };
  const initialTeams = teamsRes.success && Array.isArray(teamsRes.data) ? teamsRes.data : [];

  const kudosRes = kudosSettled.status === "fulfilled" ? kudosSettled.value : { success: false, data: [] };
  const initialKudos = kudosRes.success && Array.isArray(kudosRes.data) ? kudosRes.data : [];

  const notifRes = notifSettled.status === "fulfilled" ? notifSettled.value : { success: false, data: [] };
  const initialNotifications = notifRes.success && Array.isArray(notifRes.data) ? notifRes.data : [];

  const prefRes = prefSettled.status === "fulfilled" ? prefSettled.value : { success: false, data: [] };
  const initialPreferences = prefRes.success && Array.isArray(prefRes.data) ? prefRes.data : [];

  const activityRes = activitySettled.status === "fulfilled" ? activitySettled.value : { success: false, data: [] };
  const initialActivity = activityRes.success && Array.isArray(activityRes.data) ? activityRes.data : [];

  const redemptionsRes = redemptionsSettled.status === "fulfilled" ? redemptionsSettled.value : { success: false, data: [] };
  const initialRedemptions = redemptionsRes.success && Array.isArray(redemptionsRes.data) ? redemptionsRes.data : [];

  let initialDeliverySummary = null;
  if (isAdmin && deliverySummarySettled.status === "fulfilled" && deliverySummarySettled.value?.success) {
    initialDeliverySummary = deliverySummarySettled.value.data;
  }

  let initialDeliveriesData = null;
  if (isAdmin && deliveriesSettled.status === "fulfilled" && deliveriesSettled.value?.success) {
    initialDeliveriesData = deliveriesSettled.value.data;
  }

  let initialDashboardMetrics = null;
  if (isAdmin && dashboardMetricsSettled.status === "fulfilled" && dashboardMetricsSettled.value) {
    initialDashboardMetrics = dashboardMetricsSettled.value;
  }

  return (
    <AuraApp
      initialRole={primaryRole}
      userName={(Array.isArray(realUsers) ? realUsers.find((u: any) => u.email === session!.email)?.name : undefined) || session!.email}
      initialUsers={realUsers}
      initialAuraBalance={initialAuraBalance}
      initialCumulativeAura={initialCumulativeAura}
      initialHistory={initialHistory}
      initialTasks={initialTasks}
      initialStoreItems={initialStoreItems}
      initialRedemptions={initialRedemptions}
      initialTeams={initialTeams}
      initialKudos={initialKudos}
      initialNotifications={initialNotifications}
      initialPreferences={initialPreferences}
      initialDeliverySummary={initialDeliverySummary}
      initialDeliveriesData={initialDeliveriesData}
      initialDashboardMetrics={initialDashboardMetrics}
      initialLeaderboard={initialLeaderboard}
      sessionEmail={session!.email}
      initialTab={initialTab}
      sessionRoles={session?.roles || []}
      initialActivity={initialActivity}
    />
  );
}
