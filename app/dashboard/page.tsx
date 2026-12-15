"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import Swal from "sweetalert2";
import * as XLSX from "xlsx";
import {
  Users,
  RefreshCw,
  Calendar,
  Download,
  Plus,
  Trash2,
  Copy,
  ChevronDown,
  ChevronUp,
  Search,
  LogOut,
  Trophy,
  ArrowUpDown,
  Save,
  FileDown,
} from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  Legend as RechartsLegend,
  LineChart,
  Line,
  LabelList,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";

// 🎨 Palette สีมาตรฐานสำหรับวงจรชีวิตกำลังพล
const STATUS_COLORS = {
  ปกติ: "#10b981",
  รอลงงาน: "#38bdf8",
  ระงับการใช้งาน: "#64748b",
  สรรหา: "#f59e0b",
  แจ้งลาออก: "#f43f5e",
  ลาออก: "#f43f5e",
  เลิกจ้าง: "#D8423A",
};
const STATUS_OPTIONS = [
  "ปกติ",
  "รอลงงาน",
  "สรรหา",
  "แจ้งลาออก",
  "ลาออก",
  "เลิกจ้าง",
  "ระงับการใช้งาน",
];

const TYPE_COLORS = {
  BA: "#10b981",
  COM: "#f59e0b",
  KOE: "#3b82f6",
  MER: "#ea580c",
};

const CHART_COLORS = [
  "#2563eb",
  "#10b981",
  "#f59e0b",
  "#f43f5e",
  "#8b5cf6",
  "#06b6d4",
];
const CHART_DIMENSIONS = [
  { value: "area", label: "Area" },
  { value: "role", label: "Role" },
  { value: "employee_type", label: "Employee Type" },
  { value: "status_app", label: "Status" },
  { value: "month", label: "Month" },
];

function ThreeDimensionalBar(props: any) {
  const { x, y, width, height, fill } = props;
  if (!Number.isFinite(x) || !Number.isFinite(y) || height <= 0) return null;
  const depth = 5;
  return (
    <g>
      <polygon
        points={`${x},${y} ${x + depth},${y - depth} ${x + width + depth},${y - depth} ${x + width},${y}`}
        fill={fill}
        opacity={0.72}
      />
      <polygon
        points={`${x + width},${y} ${x + width + depth},${y - depth} ${x + width + depth},${y + height - depth} ${x + width},${y + height}`}
        fill={fill}
        opacity={0.52}
      />
      <rect x={x} y={y} width={width} height={height} fill={fill} />
    </g>
  );
}

const MONTH_NAMES: any = {
  "1": "January",
  "2": "February",
  "3": "March",
  "4": "April",
  "5": "May",
  "6": "June",
  "7": "July",
  "8": "August",
  "9": "September",
  "10": "October",
  "11": "November",
  "12": "December",
};

const parseDashboardStampDate = (value: any): Date | null => {
  if (value === null || value === undefined) return null;
  const trimmed = value.toString().trim();
  if (!trimmed) return null;

  const dateParts = trimmed.match(
    /^(\d{1,4})[-/](\d{1,2})[-/](\d{1,4})(?:$|[T\s])/,
  );

  if (dateParts) {
    const [, first, second, third] = dateParts;
    const isYearFirst = first.length === 4;
    const year = Number(isYearFirst ? first : third);
    const month = Number(second);
    const day = Number(isYearFirst ? third : first);
    const parsedDate = new Date(year, month - 1, day);

    if (
      parsedDate.getFullYear() !== year ||
      parsedDate.getMonth() !== month - 1 ||
      parsedDate.getDate() !== day
    ) {
      return null;
    }
    return parsedDate;
  }

  const parsedDate = new Date(trimmed);
  return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
};

const formatDashboardDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export default function CompleteManpowerWarRoom() {
  const router = useRouter();
  const [rawData, setRawData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSavingTarget, setIsSavingTarget] = useState(false);
  const [canManageEmployees, setCanManageEmployees] = useState(false);
  const [canManageTargets, setCanManageTargets] = useState(false);
  const [profileRole, setProfileRole] = useState<string | null>(null);
  const [profileAreaCode, setProfileAreaCode] = useState("");
  const [mounted, setMounted] = useState(false);
  const { isDarkMode } = useTheme();
  const [isTargetBoardOpen, setIsTargetBoardOpen] = useState(false);

  // 🌐 กลุ่มควบคุมฟิลเตอร์หลักด้านบนสุด
  const [filterYear, setFilterYear] = useState("All Year");
  const [filterMonth, setFilterMonth] = useState("All Month");
  const [filterArea, setFilterArea] = useState("All Area");
  const [filterAreaCode, setFilterAreaCode] = useState("All Area Code");
  const [filterRole, setFilterRole] = useState("All Role");
  const [filterEmpType, setFilterEmpType] = useState("All Employee Type");
  const [filterStatus, setFilterStatus] = useState("All Status");
  const [dateFrom, setDateFrom] = useState("2026-01-01"); // ขยายดีฟอลต์ให้ครอบคลุมต้นปีครับพี่
  const [dateTo, setDateTo] = useState("2026-06-21");

  const [chartMode, setChartMode] = useState<"percent" | "count">("percent");
  const [manualChartType, setManualChartType] = useState<
    "bar" | "donut" | "line"
  >("bar");
  const [manualGroupBy, setManualGroupBy] = useState("area");
  const [manualSeriesBy, setManualSeriesBy] = useState("status_app");
  const [manualChartValue, setManualChartValue] = useState<"count" | "percent">(
    "count",
  );
  const [searchTableTerm, setSearchTableTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [sortField, setSortField] = useState<string>("date_stamp");
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const rowsPerPage = 10;

  // 🎯 คลังข้อมูลเป้าหมายพนักงาน
  const [areaTargets, setAreaTargets] = useState<any[]>([
    {
      id: "K01",
      name: "K01",
      open: true,
      plan: { KOE: 1, MER: 17, COM: 0, BA: 1 },
      approve: { KOE: 1, MER: 17, COM: 0, BA: 1 },
    },
    {
      id: "K02",
      name: "K02",
      open: true,
      plan: { KOE: 1, MER: 5, COM: 0, BA: 1 },
      approve: { KOE: 1, MER: 2, COM: 0, BA: 1 },
    },
    {
      id: "K03",
      name: "K03",
      open: false,
      plan: { KOE: 1, MER: 10, COM: 1, BA: 2 },
      approve: { KOE: 1, MER: 8, COM: 1, BA: 2 },
    },
    {
      id: "K04",
      name: "K04",
      open: false,
      plan: { KOE: 1, MER: 12, COM: 0, BA: 1 },
      approve: { KOE: 1, MER: 10, COM: 0, BA: 1 },
    },
    {
      id: "K05",
      name: "K05",
      open: false,
      plan: { KOE: 1, MER: 8, COM: 1, BA: 1 },
      approve: { KOE: 1, MER: 7, COM: 1, BA: 1 },
    },
    {
      id: "K06",
      name: "K06",
      open: false,
      plan: { KOE: 1, MER: 15, COM: 1, BA: 2 },
      approve: { KOE: 1, MER: 12, COM: 1, BA: 2 },
    },
    {
      id: "K07",
      name: "K07",
      open: false,
      plan: { KOE: 1, MER: 11, COM: 1, BA: 1 },
      approve: { KOE: 1, MER: 9, COM: 1, BA: 1 },
    },
    {
      id: "K08",
      name: "K08",
      open: false,
      plan: { KOE: 1, MER: 10, COM: 0, BA: 1 },
      approve: { KOE: 1, MER: 10, COM: 0, BA: 1 },
    },
    {
      id: "K09",
      name: "K09",
      open: false,
      plan: { KOE: 1, MER: 10, COM: 0, BA: 1 },
      approve: { KOE: 1, MER: 10, COM: 0, BA: 1 },
    },
    {
      id: "K10",
      name: "K10",
      open: false,
      plan: { KOE: 1, MER: 10, COM: 0, BA: 1 },
      approve: { KOE: 1, MER: 10, COM: 0, BA: 1 },
    },
  ]);
  const [selectedAreaInput, setSelectedAreaInput] = useState("");

  // 🔄 ฟังก์ชันโหลดข้อมูลหลัก
  const fetchWarRoomDatabase = async () => {
    setLoading(true);
    try {
      let activeRole: string | null = null;
      let activeAreaCode = "";
      const { data: authData } = await supabase.auth.getUser();
      if (authData.user) {
        const { data: profile } = await supabase
          .from("user_profiles")
          .select("role,is_active,area_code")
          .eq("id", authData.user.id)
          .maybeSingle();
        activeRole = profile?.is_active === true ? profile.role : null;
        activeAreaCode = profile?.area_code?.trim().toUpperCase() || "";
        setProfileRole(activeRole);
        setProfileAreaCode(activeAreaCode);
        setCanManageEmployees(
          activeRole !== null && ["admin", "hr"].includes(activeRole),
        );
        setCanManageTargets(
          activeRole !== null &&
            ["admin", "hr", "supervisor"].includes(activeRole),
        );
      } else {
        setProfileRole(null);
        setProfileAreaCode("");
        setCanManageEmployees(false);
        setCanManageTargets(false);
      }

      const { data, error } = await supabase.from("data_app").select("*");
      if (error) throw error;
      if (data) setRawData(data);

      const { data: targetsData, error: targetsError } = await supabase
        .from("area_targets")
        .select("*");

      if (!targetsError && targetsData && targetsData.length > 0) {
        const baseMap: Record<string, any> = {
          K01: {
            id: "K01",
            name: "K01",
            open: false,
            plan: { KOE: 0, MER: 0, COM: 0, BA: 0 },
            approve: { KOE: 0, MER: 0, COM: 0, BA: 0 },
          },
          K02: {
            id: "K02",
            name: "K02",
            open: false,
            plan: { KOE: 0, MER: 0, COM: 0, BA: 0 },
            approve: { KOE: 0, MER: 0, COM: 0, BA: 0 },
          },
          K03: {
            id: "K03",
            name: "K03",
            open: false,
            plan: { KOE: 0, MER: 0, COM: 0, BA: 0 },
            approve: { KOE: 0, MER: 0, COM: 0, BA: 0 },
          },
          K04: {
            id: "K04",
            name: "K04",
            open: false,
            plan: { KOE: 0, MER: 0, COM: 0, BA: 0 },
            approve: { KOE: 0, MER: 0, COM: 0, BA: 0 },
          },
          K05: {
            id: "K05",
            name: "K05",
            open: false,
            plan: { KOE: 0, MER: 0, COM: 0, BA: 0 },
            approve: { KOE: 0, MER: 0, COM: 0, BA: 0 },
          },
          K06: {
            id: "K06",
            name: "K06",
            open: false,
            plan: { KOE: 0, MER: 0, COM: 0, BA: 0 },
            approve: { KOE: 0, MER: 0, COM: 0, BA: 0 },
          },
          K07: {
            id: "K07",
            name: "K07",
            open: false,
            plan: { KOE: 0, MER: 0, COM: 0, BA: 0 },
            approve: { KOE: 0, MER: 0, COM: 0, BA: 0 },
          },
          K08: {
            id: "K08",
            name: "K08",
            open: false,
            plan: { KOE: 0, MER: 0, COM: 0, BA: 0 },
            approve: { KOE: 0, MER: 0, COM: 0, BA: 0 },
          },
          K09: {
            id: "K09",
            name: "K09",
            open: false,
            plan: { KOE: 0, MER: 0, COM: 0, BA: 0 },
            approve: { KOE: 0, MER: 0, COM: 0, BA: 0 },
          },
          K10: {
            id: "K10",
            name: "K10",
            open: false,
            plan: { KOE: 0, MER: 0, COM: 0, BA: 0 },
            approve: { KOE: 0, MER: 0, COM: 0, BA: 0 },
          },
        };

        targetsData.forEach((row: any) => {
          const areaKey = row.area
            ? row.area.toString().trim().toUpperCase()
            : "";
          const roleKey = row.role
            ? row.role.toString().trim().toUpperCase()
            : "";
          const planValue = row.target_plan || 0;
          const approveValue = row.target_approve || 0;

          if (areaKey && !baseMap[areaKey]) {
            baseMap[areaKey] = {
              id: areaKey,
              name: areaKey,
              open: false,
              plan: { KOE: 0, MER: 0, COM: 0, BA: 0 },
              approve: { KOE: 0, MER: 0, COM: 0, BA: 0 },
            };
          }

          if (baseMap[areaKey]) {
            baseMap[areaKey].approve[roleKey] = approveValue;
            baseMap[areaKey].plan[roleKey] = planValue;
          }
        });
        setAreaTargets(
          Object.values(baseMap).filter(
            (areaItem: any) =>
              activeRole !== "supervisor" || areaItem.name === activeAreaCode,
          ),
        );
      } else if (activeRole === "supervisor") {
        setAreaTargets((current) =>
          current.filter((areaItem) => areaItem.name === activeAreaCode),
        );
      }
    } catch (err: any) {
      console.error("ฐานข้อมูลขัดข้อง:", err);
    } finally {
      setLoading(false);
    }
  };

  const updateEmployeeRecord = async (
    item: any,
    change: { status_app?: string; area_code?: string | null },
  ) => {
    const updates: Record<string, unknown> = {
      ...change,
      updated_at: new Date().toISOString(),
    };
    if (change.status_app) {
      const stamp = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Bangkok",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
      const [year, month, day] = stamp.split("-").map(Number);
      Object.assign(updates, {
        date_stamp: stamp,
        day_num: day,
        month_num: month,
        year_num: year,
      });
    }

    const { data, error } = await supabase
      .from("data_app")
      .update(updates)
      .eq("id", item.id)
      .select("*")
      .single();
    if (error) {
      await Swal.fire({
        icon: "error",
        title: "บันทึกไม่สำเร็จ",
        text: error.message,
        confirmButtonColor: "#83BD78",
      });
      return;
    }
    setRawData((current) =>
      current.map((row) => (row.id === item.id ? data : row)),
    );
  };

  // 💾 ฟังก์ชันยิงบันทึกค่าโควตาลงฐานข้อมูล Supabase
  const handleSaveTargetsToSupabase = async () => {
    setIsSavingTarget(true);
    try {
      const rowsToUpsert: any[] = [];
      areaTargets.forEach((areaItem) => {
        ["KOE", "MER", "COM", "BA"].forEach((roleKey) => {
          rowsToUpsert.push({
            area: areaItem.name.trim(),
            role: roleKey,
            target_plan: areaItem.plan[roleKey] || 0,
            target_approve: areaItem.approve[roleKey] || 0,
          });
        });
      });

      const { error } = await supabase
        .from("area_targets")
        .upsert(rowsToUpsert, { onConflict: "area,role" });

      if (error) throw error;

      Swal.fire({
        icon: "success",
        title: "บันทึกโควตาสำเร็จ!",
        text: "ข้อมูลกรอบกำลังพลถูกอัปเดตและซิงค์ไปหน้าห้องคะแนน KPI เรียบร้อยแล้วครับพี่!",
        background: isDarkMode ? "#25354a" : "#ffffff",
        color: isDarkMode ? "#f8fafc" : "#1e293b",
        confirmButtonColor: "#10b981",
      });
    } catch (err: any) {
      console.error("เซฟข้อมูลเป้าหมายพัง:", err);
      Swal.fire({
        icon: "error",
        title: "บันทึกข้อมูลล้มเหลว",
        text:
          err.message ||
          "เกิดปัญหาขัดข้องเกี่ยวกับการยืนยันสิทธิ์เข้าตาราง area_targets",
        background: isDarkMode ? "#25354a" : "#ffffff",
        color: isDarkMode ? "#f8fafc" : "#1e293b",
      });
    } finally {
      setIsSavingTarget(false);
    }
  };

  useEffect(() => {
    fetchWarRoomDatabase();
    setMounted(true);

    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    setDateTo(`${yyyy}-${mm}-${dd}`);
  }, []);

  // 📊 UseMemo รวบรวมฟิลเตอร์
  const availableYears = useMemo(
    () => [
      "All Year",
      ...Array.from(
        new Set(
          rawData
            .map(
              (d) =>
                parseDashboardStampDate(d.date_stamp)
                  ?.getFullYear()
                  .toString() ?? d.year_num?.toString(),
            )
            .filter(Boolean),
        ),
      ),
    ],
    [rawData],
  );

  const availableMonths = useMemo(
    () => [
      "All Month",
      ...Array.from(
        new Set(
          rawData
            .map((d) => {
              const date = parseDashboardStampDate(d.date_stamp);
              return date
                ? (date.getMonth() + 1).toString()
                : d.month_num?.toString();
            })
            .filter(Boolean),
        ),
      ),
    ],
    [rawData],
  );

  const availableAreas = useMemo(
    () => [
      "All Area",
      ...Array.from(new Set(rawData.map((d) => d.area).filter(Boolean))),
    ],
    [rawData],
  );

  const availableAreaCodes = useMemo(
    () => [
      "All Area Code",
      ...Array.from(new Set(rawData.map((d) => d.area_code).filter(Boolean))),
    ],
    [rawData],
  );

  const handleClearAllFilters = () => {
    setFilterYear("All Year");
    setFilterMonth("All Month");
    setFilterArea("All Area");
    setFilterAreaCode("All Area Code");
    setFilterRole("All Role");
    setFilterEmpType("All Employee Type");
    setFilterStatus("All Status");
    setSearchTableTerm(""); // ✨ แก้จากเดิมที่ไม่มีคำว่า set ครับพี่
    setCurrentPage(1);
    setDateFrom("2026-01-01");

    const today = new Date();
    setDateTo(
      `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`,
    );
  };

  const handleLogoutSystem = () => {
    Swal.fire({
      title: "ออกจากระบบ?",
      text: "ต้องการออกจากระบบรายงานกำลังพลใช่ไหม?",
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: isDarkMode ? "#2b3c53" : "#64748b",
      confirmButtonText: "ใช่, ออกจากระบบ",
      cancelButtonText: "ยกเลิก",
      background: isDarkMode ? "#25354a" : "#ffffff",
      color: isDarkMode ? "#f8fafc" : "#1e293b",
    }).then(async (result) => {
      if (result.isConfirmed) {
        await supabase.auth.signOut();
        router.push("/login");
      }
    });
  };

  // 📊 1. บล็อกกรองข้อมูลหลักอัจฉริยะ (ยึดตามวันที่และคอลัมน์ status_app ตามสูตรของพี่ยอด)
  const filteredData = useMemo(() => {
    return rawData.filter((item) => {
      const stampDate = parseDashboardStampDate(item.date_stamp);
      const itemYear =
        stampDate?.getFullYear() ??
        (item.year_num ? parseInt(item.year_num, 10) : null);
      const itemMonth = stampDate
        ? stampDate.getMonth() + 1
        : item.month_num
          ? parseInt(item.month_num, 10)
          : null;
      const cleanItemDate = stampDate ? formatDashboardDate(stampDate) : null;

      if (filterYear !== "All Year") {
        const selectedYear = parseInt(filterYear, 10);
        if (itemYear !== selectedYear) return false;
      }

      if (filterMonth !== "All Month") {
        const selectedMonth = parseInt(filterMonth, 10);
        if (itemMonth !== selectedMonth) return false;
      }

      if (cleanItemDate) {
        if (dateFrom && cleanItemDate < dateFrom) return false;
        if (dateTo && cleanItemDate > dateTo) return false;
      }

      if (filterArea !== "All Area" && item.area !== filterArea) return false;
      if (
        filterAreaCode !== "All Area Code" &&
        item.area_code !== filterAreaCode
      )
        return false;
      if (filterRole !== "All Role" && item.role !== filterRole) return false;
      if (
        filterEmpType !== "All Employee Type" &&
        item.employee_type !== filterEmpType
      )
        return false;
      if (filterStatus !== "All Status" && item.status_app !== filterStatus)
        return false;

      return true;
    });
  }, [
    rawData,
    filterYear,
    filterMonth,
    filterArea,
    filterAreaCode,
    filterRole,
    filterEmpType,
    filterStatus,
    dateFrom,
    dateTo,
  ]);

  // 📋 ✨ คำนวณแกนสถิติตัวแปรหลักตรงนี้ที่เดียวจบ (ลบชุดซ้ำด้านล่างออกแล้วครับ)
  const totalCount = filteredData.length;
  const activeCount = filteredData.filter(
    (d) => d.status_app === "ปกติ",
  ).length;
  const waitingCount = filteredData.filter(
    (d) => d.status_app === "รอลงงาน",
  ).length;
  const recruitingCount = filteredData.filter(
    (d) => d.status_app === "สรรหา",
  ).length;
  const resignedCount = filteredData.filter((d) =>
    ["แจ้งลาออก", "ลาออก", "เลิกจ้าง"].includes(d.status_app),
  ).length;
  const suspendedCount = filteredData.filter(
    (d) => d.status_app === "ระงับการใช้งาน",
  ).length;

  // 📈 2. คำนวณยอดเป้าหมายสะสมและคอลัมน์ TOTAL ให้ผันแปรแมตช์ตามตัวกรองด้านบน
  const globalTargetSum = useMemo(() => {
    return areaTargets.reduce(
      (acc, area) => {
        // ดักฟิลเตอร์เฉพาะกรณีเลือก Area เจาะจงจากด้านบน
        if (filterArea !== "All Area" && area.name !== filterArea) return acc;
        if (filterAreaCode !== "All Area Code" && area.id !== filterAreaCode)
          return acc;

        const roles = ["KOE", "MER", "COM", "BA"];
        roles.forEach((r) => {
          if (filterRole !== "All Role" && r !== filterRole) return;
          acc.plan[r] += area.plan[r] || 0;
          acc.approve[r] += area.approve[r] || 0;
        });

        return acc;
      },
      {
        plan: { KOE: 0, MER: 0, COM: 0, BA: 0 },
        approve: { KOE: 0, MER: 0, COM: 0, BA: 0 },
      },
    );
  }, [areaTargets, filterArea, filterAreaCode, filterRole]); // เอา filteredData ออกจากตัวเฝ้าดูเพื่อลดการหน่วงของบอร์ด

  // 📈 3. ชุดข้อมูลสถิติสำหรับวาดกราฟเส้น Headcount Trend
  const monthlyTimelineData = useMemo(() => {
    const monthsMap: Record<string, any> = {};

    filteredData.forEach((item) => {
      const stampDate = parseDashboardStampDate(item.date_stamp);
      const y =
        stampDate?.getFullYear().toString() ||
        item.year_num?.toString() ||
        "2026";
      const monthNumber = stampDate
        ? stampDate.getMonth() + 1
        : parseInt(item.month_num, 10);
      const m = Number.isFinite(monthNumber)
        ? monthNumber.toString().padStart(2, "0")
        : "";
      if (!m) return;
      const key = `${y}-${m}`;

      if (!monthsMap[key]) {
        monthsMap[key] = {
          month: key,
          total: 0,
          ปกติ: 0,
          รอลงงาน: 0,
          ระงับการใช้งาน: 0,
          สรรหา: 0,
          แจ้งลาออก: 0,
        };
      }

      monthsMap[key].total += 1;
      if (item.status_app === "ปกติ") monthsMap[key]["ปกติ"] += 1;
      else if (item.status_app === "รอลงงาน") monthsMap[key]["รอลงงาน"] += 1;
      else if (item.status_app === "ระงับการใช้งาน")
        monthsMap[key]["ระงับการใช้งาน"] += 1;
      else if (item.status_app === "สรรหา") monthsMap[key]["สรรหา"] += 1;
      else if (item.status_app === "แจ้งลาออก")
        monthsMap[key]["แจ้งลาออก"] += 1;
    });

    return Object.values(monthsMap)
      .map((m: any) => {
        const shareVal =
          filteredData.length > 0 ? (m.total / filteredData.length) * 100 : 0;
        return {
          month: m.month,
          Share: parseFloat(shareVal.toFixed(1)),
          ปกติ: m["ปกติ"],
          รอลงงาน: m["รอลงงาน"],
          ระงับการใช้งาน: m["ระงับการใช้งาน"],
          สรรหา: m["สรรหา"],
          แจ้งลาออก: m["แจ้งลาออก"],
        };
      })
      .sort((a, b) => a.month.localeCompare(b.month));
  }, [filteredData]);

  const manualChartData = useMemo(() => {
    const formatDimension = (item: any, dimension: string) => {
      if (dimension === "month") {
        const date = parseDashboardStampDate(item.date_stamp);
        const year = date?.getFullYear() ?? item.year_num;
        const month = date ? date.getMonth() + 1 : Number(item.month_num);
        return year && month
          ? `${year}-${String(month).padStart(2, "0")}`
          : "ไม่ระบุ";
      }
      return String(item[dimension] || "ไม่ระบุ");
    };

    const groups = new Map<string, Record<string, any>>();
    filteredData.forEach((item) => {
      const group = formatDimension(item, manualGroupBy);
      const series = formatDimension(item, manualSeriesBy);
      const row = groups.get(group) || { name: group, _total: 0 };
      row[series] = (row[series] || 0) + 1;
      row._total += 1;
      groups.set(group, row);
    });

    const rows = Array.from(groups.values()).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true }),
    );
    const seriesNames = Array.from(
      new Set(
        rows.flatMap((row) =>
          Object.keys(row).filter((key) => key !== "name" && key !== "_total"),
        ),
      ),
    ).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    return {
      seriesNames,
      rows: rows.map((row) => {
        const result: Record<string, any> = { name: row.name };
        seriesNames.forEach((series) => {
          result[series] =
            manualChartValue === "percent"
              ? Number((((row[series] || 0) / row._total) * 100).toFixed(1))
              : row[series] || 0;
        });
        return result;
      }),
    };
  }, [filteredData, manualGroupBy, manualSeriesBy, manualChartValue]);

  const exportChartsPdf = () => {
    const removePrintMode = () =>
      document.body.classList.remove("charts-printing");
    document.body.classList.add("charts-printing");
    window.addEventListener("afterprint", removePrintMode, { once: true });
    window.setTimeout(() => window.print(), 100);
  };

  const pieStatusData = [
    { name: "ปกติ", value: activeCount },
    { name: "รอลงงาน", value: waitingCount },
    { name: "ระงับการใช้งาน", value: suspendedCount },
    { name: "สรรหา", value: recruitingCount },
    { name: "แจ้งลาออก", value: resignedCount },
  ].filter((v) => v.value > 0);

  const pieTypeData = ["BA", "COM", "KOE", "MER"]
    .map((type) => ({
      name: type,
      value: filteredData.filter((d) => d.employee_type === type).length,
    }))
    .filter((v) => v.value > 0);

  const handleAddNewAreaBlock = () => {
    if (
      !selectedAreaInput ||
      areaTargets.some((t) => t.id === selectedAreaInput)
    )
      return;
    setAreaTargets([
      ...areaTargets,
      {
        id: selectedAreaInput,
        name: selectedAreaInput,
        open: true,
        plan: { KOE: 0, MER: 0, COM: 0, BA: 0 },
        approve: { KOE: 0, MER: 0, COM: 0, BA: 0 },
      },
    ]);
    setSelectedAreaInput("");
  };

  const handleCopyStructureValues = (idx: number) => {
    const freshData = [...areaTargets];
    freshData[idx].plan = { KOE: 1, MER: 15, COM: 1, BA: 1 };
    freshData[idx].approve = { KOE: 1, MER: 12, COM: 1, BA: 1 };
    setAreaTargets(freshData);
  };

  const handleSortToggle = (field: string) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const indexOfLastRow = currentPage * rowsPerPage;
  const indexOfFirstRow = indexOfLastRow - rowsPerPage;

  const searchedRows = [...filteredData].filter((item) => {
    if (!searchTableTerm) return true;
    const term = searchTableTerm.toLowerCase();
    return (
      item.fullname?.toLowerCase().includes(term) ||
      item.employee_id?.toString().includes(term) ||
      item.area_code?.toLowerCase().includes(term)
    );
  });

  const sortedTableRows = searchedRows.sort((a, b) => {
    const valA = a[sortField] || "";
    const valB = b[sortField] || "";
    return sortAsc ? (valA > valB ? 1 : -1) : valA < valB ? 1 : -1;
  });

  const currentTableData = sortedTableRows.slice(
    indexOfFirstRow,
    indexOfLastRow,
  );
  const totalPagesCount = Math.ceil(sortedTableRows.length / rowsPerPage);

  const handleExportExcel = () => {
    const workbook = XLSX.utils.book_new();
    const dataSheet = XLSX.utils.json_to_sheet(
      searchedRows.map((item) => ({
        "DATE STAMP": item.date_stamp || "",
        "EMPLOYEE ID": item.employee_id || "",
        FULLNAME: item.fullname || "",
        AREA: item.area || "",
        "AREA CODE": item.area_code || "",
        ROLE: item.role || "",
        VERSION: item.version || "",
        "STATUS APP": item.status_app || "",
      })),
    );
    dataSheet["!cols"] = [
      { wch: 20 },
      { wch: 16 },
      { wch: 30 },
      { wch: 12 },
      { wch: 16 },
      { wch: 12 },
      { wch: 16 },
      { wch: 20 },
    ];
    XLSX.utils.book_append_sheet(workbook, dataSheet, "Manpower Data");

    const areaSummary = areaTargets
      .filter((area) => filterArea === "All Area" || area.name === filterArea)
      .map((area) => {
        const areaRows = filteredData.filter((row) => row.area === area.name);
        const latestByEmployee = new Map<string, any>();
        areaRows.forEach((row) => {
          const employeeKey =
            row.employee_id?.toString().trim() ||
            row.fullname?.toString().trim();
          if (!employeeKey) return;
          const current = latestByEmployee.get(employeeKey);
          const rowTime =
            parseDashboardStampDate(row.date_stamp)?.getTime() || 0;
          const currentTime =
            parseDashboardStampDate(current?.date_stamp)?.getTime() || 0;
          if (!current || rowTime >= currentTime) {
            latestByEmployee.set(employeeKey, row);
          }
        });
        const latestRows = Array.from(latestByEmployee.values());
        const activeByRole = latestRows.filter(
          (row) =>
            row.status_app === "ปกติ" &&
            ["MER", "COM", "BA"].includes(
              row.employee_type?.toString().trim().toUpperCase(),
            ),
        ).length;
        const approvedTarget =
          (area.approve.MER || 0) +
          (area.approve.COM || 0) +
          (area.approve.BA || 0);
        const people = Array.from(
          new Set(
            areaRows
              .filter((row) => ["MER", "COM", "BA"].includes(row.employee_type))
              .map((row) => row.fullname)
              .filter(Boolean),
          ),
        );
        const evaluationDate = parseDashboardStampDate(dateTo) || new Date();
        const totalPenalty = people.reduce((sum, name) => {
          const personRows = rawData
            .filter(
              (row) =>
                row.fullname === name &&
                ["MER", "COM", "BA"].includes(row.employee_type),
            )
            .sort(
              (first, second) =>
                (parseDashboardStampDate(first.date_stamp)?.getTime() || 0) -
                (parseDashboardStampDate(second.date_stamp)?.getTime() || 0),
            );
          let penalty = 0;
          let cycleStart: Date | null = null;
          personRows.forEach((row) => {
            const date = parseDashboardStampDate(row.date_stamp);
            if (!date) return;
            if (
              ["แจ้งลาออก", "ลาออก", "เลิกจ้าง", "ให้ออก"].includes(
                row.status_app,
              ) ||
              row.status_app === "สรรหา"
            ) {
              if (!cycleStart) cycleStart = date;
            } else if (row.status_app === "ปกติ" && cycleStart) {
              const days = Math.floor(
                (date.getTime() - cycleStart.getTime()) / 86400000,
              );
              if (days > 15) penalty += Math.min(days - 15, 30);
              cycleStart = null;
            }
          });
          if (cycleStart) {
            const days = Math.floor(
              (evaluationDate.getTime() - cycleStart.getTime()) / 86400000,
            );
            if (days > 15) penalty += Math.min(days - 15, 30);
          }
          return sum + penalty;
        }, 0);
        const averagePenalty = people.length ? totalPenalty / people.length : 0;
        const baseScore =
          approvedTarget > 0 ? (activeByRole / approvedTarget) * 100 : 0;

        return {
          Area: area.name,
          "Approved Target": approvedTarget,
          "Actual Active": activeByRole,
          "Base KPI Score (%)": Number(baseScore.toFixed(1)),
          "Average Scale Penalty": Number(averagePenalty.toFixed(2)),
          "Adjusted KPI Score (%)": Number(
            Math.max(baseScore - averagePenalty, 0).toFixed(1),
          ),
          "Active KOE": latestRows.filter(
            (row) =>
              row.status_app === "ปกติ" &&
              row.employee_type?.toString().trim().toUpperCase() === "KOE",
          ).length,
          "All Active Roles": latestRows.filter(
            (row) => row.status_app === "ปกติ",
          ).length,
        };
      });
    const summarySheet = XLSX.utils.json_to_sheet(areaSummary);
    summarySheet["!cols"] = [
      { wch: 14 },
      { wch: 20 },
      { wch: 18 },
      { wch: 22 },
      { wch: 23 },
      { wch: 24 },
      { wch: 16 },
      { wch: 20 },
    ];
    XLSX.utils.book_append_sheet(workbook, summarySheet, "KPI by Area");
    XLSX.writeFile(workbook, `Manpower_Report_${dateTo}.xlsx`);
  };

  return (
    <div
      className={`theme-page-surface min-h-screen flex flex-col gap-6 font-sans p-4 md:p-6 select-none transition-colors duration-300 ${isDarkMode ? "text-slate-100" : "text-slate-800"}`}
    >
      {/* Header Bar */}
      <div
        className={`order-1 border rounded-2xl p-4 flex flex-col md:flex-row items-center justify-between gap-4 shadow-2xl transition-colors duration-300 ${isDarkMode ? "bg-[#0B132B] border-[#1C2541]" : "bg-white border-slate-200"}`}
      >
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-600/10 text-blue-400 rounded-xl border border-blue-500/20">
            <Users size={22} />
          </div>
          <div>
            <h1
              className={`text-xl font-black uppercase ${isDarkMode ? "text-white" : "text-slate-900"}`}
            >
              Workforce overview
            </h1>
            <p className="text-[11px] text-slate-400 font-bold uppercase mt-0.5">
              Recruitment planning & performance
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="hidden items-center gap-1 text-slate-400 sm:flex">
            <Calendar size={13} />{" "}
            {mounted
              ? new Date().toLocaleDateString("en-US", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : "Loading..."}
          </span>
          <button
            type="button"
            onClick={fetchWarRoomDatabase}
            aria-label="Refresh workforce data"
            title="Refresh workforce data"
            className={`p-2 rounded-xl border transition-all ${isDarkMode ? "bg-[#1C2541] border-slate-700/60 hover:bg-slate-700 text-slate-200" : "bg-slate-100 border-slate-200 hover:bg-slate-200 text-slate-700"}`}
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          </button>
          <button
            type="button"
            onClick={() => router.push("/kpi")}
            aria-label="Performance and KPI"
            title="Performance and KPI"
            className={`flex items-center gap-1 border px-3 py-2 rounded-xl transition-all ${isDarkMode ? "bg-[#1C2541] border-slate-700/60 hover:bg-slate-700 text-slate-200" : "bg-slate-100 border-slate-200 hover:bg-slate-200 text-slate-700"}`}
          >
            <Trophy size={14} className="text-yellow-400" />
            <span className="hidden sm:inline">KPI Scoring</span>
          </button>
          <button
            type="button"
            onClick={handleLogoutSystem}
            aria-label="Sign out"
            title="Sign out"
            className="p-2 bg-red-600/10 hover:bg-red-600/20 text-red-400 rounded-xl border border-red-500/20 cursor-pointer"
          >
            <LogOut size={14} />
          </button>
        </div>
      </div>

      {/* Dynamic Filter Panel */}
      <div
        className={`order-2 border rounded-2xl p-5 shadow-xl space-y-4 transition-colors duration-300 ${isDarkMode ? "bg-[#0B132B] border-[#1C2541]" : "bg-white border-slate-200"}`}
      >
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs font-bold">
          <div>
            <label className="block text-slate-400 mb-1.5 uppercase tracking-wider text-[10px]">
              Year
            </label>
            <select
              value={filterYear}
              onChange={(e) => {
                setFilterYear(e.target.value);
                setCurrentPage(1);
              }}
              className={`w-full border rounded-xl px-3 py-2 font-black outline-none cursor-pointer ${isDarkMode ? "bg-[#111A36] border-[#222F54] text-white" : "bg-slate-50 border-slate-200 text-slate-800"}`}
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-400 mb-1.5 uppercase tracking-wider text-[10px]">
              Month
            </label>
            <select
              value={filterMonth}
              onChange={(e) => {
                setFilterMonth(e.target.value);
                setCurrentPage(1);
              }}
              className={`w-full border rounded-xl px-3 py-2 font-black outline-none cursor-pointer ${isDarkMode ? "bg-[#111A36] border-[#222F54] text-white" : "bg-slate-50 border-slate-200 text-slate-800"}`}
            >
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m === "All Month" ? m : MONTH_NAMES[m] || `Month ${m}`}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-400 mb-1.5 uppercase tracking-wider text-[10px]">
              Area
            </label>
            <select
              value={filterArea}
              onChange={(e) => {
                setFilterArea(e.target.value);
                setCurrentPage(1);
              }}
              className={`w-full border rounded-xl px-3 py-2 font-black outline-none cursor-pointer ${isDarkMode ? "bg-[#111A36] border-[#222F54] text-white" : "bg-slate-50 border-slate-200 text-slate-800"}`}
            >
              {availableAreas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-400 mb-1.5 uppercase tracking-wider text-[10px]">
              Area Code
            </label>
            <select
              value={filterAreaCode}
              onChange={(e) => {
                setFilterAreaCode(e.target.value);
                setCurrentPage(1);
              }}
              className={`w-full border rounded-xl px-3 py-2 font-black outline-none cursor-pointer ${isDarkMode ? "bg-[#111A36] border-[#222F54] text-white" : "bg-slate-50 border-slate-200 text-slate-800"}`}
            >
              {availableAreaCodes.map((ac) => (
                <option key={ac} value={ac}>
                  {ac}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* ✨ เพิ่มกล่อง Date From คู่ขนานสยบบั๊กกรองเวลาซ่อนแอบเรียบร้อยครับพี่ */}
        <div className="flex flex-col sm:flex-row items-end gap-3 pt-1 text-xs font-bold">
          <div className="w-full sm:w-1/4">
            <label className="block text-slate-400 mb-1.5 uppercase tracking-wider text-[10px]">
              Date From
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setCurrentPage(1);
              }}
              className={`w-full border rounded-xl px-3 py-1.5 outline-none font-black ${isDarkMode ? "bg-[#111A36] border-[#222F54] text-white" : "bg-slate-50 border-slate-200 text-slate-800"}`}
            />
          </div>
          <div className="w-full sm:w-1/4">
            <label className="block text-slate-400 mb-1.5 uppercase tracking-wider text-[10px]">
              Date To
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setCurrentPage(1);
              }}
              className={`w-full border rounded-xl px-3 py-1.5 outline-none font-black ${isDarkMode ? "bg-[#111A36] border-[#222F54] text-white" : "bg-slate-50 border-slate-200 text-slate-800"}`}
            />
          </div>
          <button
            onClick={handleClearAllFilters}
            className={`border px-4 py-2.5 rounded-xl transition-all cursor-pointer mt-4 sm:mt-0 ${isDarkMode ? "bg-[#1C2541] border-slate-700 text-slate-300 hover:bg-slate-700" : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"}`}
          >
            ✕ Clear Filters
          </button>
        </div>
      </div>

      {/* Target Summary Section */}
      <div
        className={`order-4 border rounded-2xl p-5 shadow-2xl space-y-5 transition-colors duration-300 ${isDarkMode ? "bg-[#0B132B] border-[#1C2541]" : "bg-white border-slate-200"}`}
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b pb-3 border-slate-800/40">
          <h3
            className={`text-sm font-black flex items-center gap-1.5 ${isDarkMode ? "text-white" : "text-slate-900"}`}
          >
            🎯 Target Configuration Board (กรอบอัตรากำลังพลสะสม)
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            {isTargetBoardOpen && canManageTargets && (
              <>
                {profileRole !== "supervisor" && (
                  <>
                    <select
                      value={selectedAreaInput}
                      onChange={(e) => setSelectedAreaInput(e.target.value)}
                      className={`border px-2 py-1.5 rounded-xl outline-none font-bold ${isDarkMode ? "bg-[#111A36] border-[#222F54] text-slate-200" : "bg-slate-50 border-slate-200 text-slate-800"}`}
                    >
                      <option value="">เลือก Area เพื่อเพิ่ม Target</option>
                      {[
                        "K01",
                        "K02",
                        "K03",
                        "K04",
                        "K05",
                        "K06",
                        "K07",
                        "K08",
                        "K09",
                        "K10",
                      ].map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={handleAddNewAreaBlock}
                      className={`flex items-center gap-1 border px-3 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${isDarkMode ? "bg-[#1C2541] border-slate-700 text-white" : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"}`}
                    >
                      <Plus size={13} /> เพิ่ม Area
                    </button>
                  </>
                )}
                <button
                  onClick={handleSaveTargetsToSupabase}
                  disabled={isSavingTarget}
                  className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-4 py-1.5 rounded-xl font-black transition-all cursor-pointer shadow-md"
                >
                  {isSavingTarget ? (
                    <RefreshCw size={13} className="animate-spin" />
                  ) : (
                    <Save size={13} />
                  )}
                  {isSavingTarget ? "กำลังบันทึก..." : "บันทึก Target ทั้งหมด"}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setIsTargetBoardOpen((isOpen) => !isOpen)}
              aria-expanded={isTargetBoardOpen}
              className={`flex items-center gap-1 border px-3 py-1.5 rounded-xl transition-colors ${isDarkMode ? "border-slate-700 text-slate-300 hover:bg-slate-800" : "border-slate-200 text-slate-600 hover:bg-slate-100"}`}
            >
              {isTargetBoardOpen ? (
                <ChevronUp size={14} />
              ) : (
                <ChevronDown size={14} />
              )}
              {isTargetBoardOpen ? "ซ่อนการตั้งค่า" : "ตั้งค่า Target"}
            </button>
          </div>
        </div>

        {isTargetBoardOpen && (
          <>
            {/* แผงควบคุมกล่องรวมสะสมชั้นนำตัวใหม่ */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-black">
              <div
                className={`p-4 rounded-xl border space-y-2 ${isDarkMode ? "bg-[#111728] border-slate-800" : "bg-slate-50 border-slate-200"}`}
              >
                <span className="text-yellow-500 text-[11px] uppercase block font-black">
                  📋 Total Target Plan สะสม
                </span>
                <div className="grid grid-cols-5 gap-2 text-center text-sm">
                  {["KOE", "MER", "COM", "BA"].map((r) => (
                    <div
                      key={r}
                      className={`p-2 rounded-lg border ${isDarkMode ? "bg-[#060A13] border-slate-800" : "bg-white border-slate-200"}`}
                    >
                      <span className="text-[10px] text-slate-500 block font-bold">
                        {r}
                      </span>
                      <span
                        className={`font-mono text-base font-black ${isDarkMode ? "text-white" : "text-slate-900"}`}
                      >
                        {(globalTargetSum.plan as any)[r]}
                      </span>
                    </div>
                  ))}
                  <div
                    className={`p-2 rounded-lg border ${isDarkMode ? "bg-yellow-500/10 border-yellow-500/20" : "bg-yellow-50 border-yellow-200"}`}
                  >
                    <span className="text-[10px] text-yellow-500 block font-black">
                      TOTAL
                    </span>
                    <span className="font-mono text-base font-black text-yellow-500">
                      {globalTargetSum.plan.KOE +
                        globalTargetSum.plan.MER +
                        globalTargetSum.plan.COM +
                        globalTargetSum.plan.BA}
                    </span>
                  </div>
                </div>
              </div>

              <div
                className={`p-4 rounded-xl border space-y-2 ${isDarkMode ? "bg-[#111728] border-slate-800" : "bg-slate-50 border-slate-200"}`}
              >
                <span className="text-emerald-500 text-[11px] uppercase block font-black">
                  ✅ Total Target Approve สะสม
                </span>
                <div className="grid grid-cols-5 gap-2 text-center text-sm">
                  {["KOE", "MER", "COM", "BA"].map((r) => (
                    <div
                      key={r}
                      className={`p-2 rounded-lg border ${isDarkMode ? "bg-[#060A13] border-slate-800" : "bg-white border-slate-200"}`}
                    >
                      <span className="text-[10px] text-slate-500 block font-bold">
                        {r}
                      </span>
                      <span
                        className={`font-mono text-base font-black ${isDarkMode ? "text-white" : "text-slate-900"}`}
                      >
                        {(globalTargetSum.approve as any)[r]}
                      </span>
                    </div>
                  ))}
                  <div
                    className={`p-2 rounded-lg border ${isDarkMode ? "bg-emerald-500/10 border-emerald-500/20" : "bg-emerald-50 border-emerald-200"}`}
                  >
                    <span className="text-[10px] text-emerald-500 block font-black">
                      TOTAL
                    </span>
                    <span className="font-mono text-base font-black text-emerald-500">
                      {globalTargetSum.approve.KOE +
                        globalTargetSum.approve.MER +
                        globalTargetSum.approve.COM +
                        globalTargetSum.approve.BA}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Accordion รายพื้นที่ */}
            <div className="space-y-3 text-xs font-bold pt-2">
              {areaTargets.map((area, idx) => (
                <div
                  key={area.id}
                  className={`border rounded-xl p-4 space-y-3 transition-colors duration-300 ${isDarkMode ? "bg-[#111728] border-slate-800" : "bg-slate-50 border-slate-200"}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 px-2 py-0.5 rounded font-black text-[10px]">
                      {area.name} Area Target
                    </span>
                    <button
                      onClick={() => {
                        const copy = [...areaTargets];
                        copy[idx].open = !copy[idx].open;
                        setAreaTargets(copy);
                      }}
                      className="text-slate-400"
                    >
                      {area.open ? (
                        <ChevronUp size={15} />
                      ) : (
                        <ChevronDown size={15} />
                      )}
                    </button>
                  </div>

                  {area.open && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
                      <div className="space-y-1.5">
                        <span className="text-[10px] text-yellow-600 font-bold block">
                          Target Plan
                        </span>
                        <div className="grid grid-cols-5 gap-2 text-center">
                          {["KOE", "MER", "COM", "BA"].map((r) => (
                            <div
                              key={r}
                              className={`border p-1.5 rounded-lg ${isDarkMode ? "bg-[#17203A] border-slate-800" : "bg-white border-slate-200"}`}
                            >
                              <span className="text-[9px] text-slate-400 block">
                                {r}
                              </span>
                              <input
                                type="number"
                                disabled={!canManageTargets}
                                value={(area.plan as any)[r]}
                                onChange={(e) => {
                                  const copy = [...areaTargets];
                                  copy[idx].plan[r] =
                                    parseInt(e.target.value) || 0;
                                  setAreaTargets(copy);
                                }}
                                className={`bg-transparent w-full text-center font-mono font-black outline-none ${isDarkMode ? "text-white" : "text-slate-900"}`}
                              />
                            </div>
                          ))}
                          <div
                            className={`border p-1.5 rounded-lg flex flex-col justify-center ${isDarkMode ? "bg-[#242A3D] border-yellow-500/20 text-yellow-400" : "bg-yellow-50 border-yellow-200 text-yellow-600"}`}
                          >
                            <span className="text-[9px] opacity-70 block font-black">
                              TOTAL
                            </span>
                            <span className="font-mono font-black text-xs">
                              {area.plan.KOE +
                                area.plan.MER +
                                area.plan.COM +
                                area.plan.BA}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <span className="text-[10px] text-emerald-600 font-bold block">
                          Target Approve
                        </span>
                        <div className="grid grid-cols-5 gap-2 text-center">
                          {["KOE", "MER", "COM", "BA"].map((r) => (
                            <div
                              key={r}
                              className={`border p-1.5 rounded-lg ${isDarkMode ? "bg-[#17203A] border-slate-800" : "bg-white border-slate-200"}`}
                            >
                              <span className="text-[9px] text-slate-400 block">
                                {r}
                              </span>
                              <input
                                type="number"
                                disabled={!canManageTargets}
                                value={(area.approve as any)[r]}
                                onChange={(e) => {
                                  const copy = [...areaTargets];
                                  copy[idx].approve[r] =
                                    parseInt(e.target.value) || 0;
                                  setAreaTargets(copy);
                                }}
                                className={`bg-transparent w-full text-center font-mono font-black outline-none ${isDarkMode ? "text-white" : "text-slate-900"}`}
                              />
                            </div>
                          ))}
                          <div
                            className={`border p-1.5 rounded-lg flex flex-col justify-center ${isDarkMode ? "bg-[#1B2C2B] border-emerald-500/20 text-emerald-400" : "bg-emerald-50 border-emerald-200 text-emerald-600"}`}
                          >
                            <span className="text-[9px] opacity-70 block font-black">
                              TOTAL
                            </span>
                            <span className="font-mono font-black text-xs">
                              {area.approve.KOE +
                                area.approve.MER +
                                area.approve.COM +
                                area.approve.BA}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div
                        className={`flex items-center gap-2 lg:col-span-2 pt-2 border-t text-[10px] ${isDarkMode ? "border-slate-800/40" : "border-slate-200"}`}
                      >
                        <button
                          onClick={() => handleCopyStructureValues(idx)}
                          disabled={!canManageTargets}
                          className={`flex items-center gap-1 border px-3 py-1 rounded-lg transition-all ${isDarkMode ? "bg-[#1C2541] border-slate-700 text-slate-300" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}`}
                        >
                          <Copy size={11} /> โหลดค่าดีฟอลต์แนะนำ
                        </button>
                        {profileRole !== "supervisor" && (
                          <button
                            onClick={() =>
                              setAreaTargets(
                                areaTargets.filter((t) => t.id !== area.id),
                              )
                            }
                            className="flex items-center gap-1 bg-red-600/10 text-red-500 border border-red-500/20 px-3 py-1 rounded-lg"
                          >
                            <Trash2 size={11} /> ถอนพื้นที่ออก
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Main Counter Blocks */}
      <div className="order-3 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div
          className={`border p-3 rounded-xl flex items-center justify-between shadow-xl transition-colors duration-300 ${isDarkMode ? "bg-[#0B132B] border-[#1C2541]" : "bg-white border-slate-200"}`}
        >
          <div className="space-y-0.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase block">
              Total Employees
            </span>
            <h4
              className={`text-xl font-black ${isDarkMode ? "text-white" : "text-slate-900"}`}
            >
              {totalCount.toLocaleString()}
            </h4>
            <span className="text-[9px] bg-blue-600/10 text-blue-400 px-1.5 py-0.5 rounded font-bold">
              Active Filtered
            </span>
          </div>
          <div
            className={`p-2 rounded-lg ${isDarkMode ? "bg-slate-800/80 text-slate-400" : "bg-slate-100 text-slate-700"}`}
          >
            <Users size={16} />
          </div>
        </div>
        {["ปกติ", "รอลงงาน", "สรรหา", "แจ้งลาออก", "ระงับการใช้งาน"].map(
          (st) => {
            const matchCount =
              st === "ปกติ"
                ? activeCount
                : st === "รอลงงาน"
                  ? waitingCount
                  : st === "สรรหา"
                    ? recruitingCount
                    : st === "แจ้งลาออก"
                      ? resignedCount
                      : suspendedCount;
            return (
              <div
                key={st}
                className={`border p-3 rounded-xl flex items-center justify-between shadow-xl transition-colors duration-300 ${isDarkMode ? "bg-[#0B132B] border-[#1C2541]" : "bg-white border-slate-200"}`}
                style={{
                  borderLeftWidth: "4px",
                  borderLeftColor: (STATUS_COLORS as any)[st] || "#64748b",
                }}
              >
                <div className="space-y-0.5">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">
                    สถานะ {st}
                  </span>
                  <h4
                    className={`text-xl font-black ${isDarkMode ? "text-white" : "text-slate-900"}`}
                  >
                    {matchCount.toLocaleString()}
                  </h4>
                  <span className="text-[9px] text-slate-500 block font-bold">
                    ตามการกรอง Filter
                  </span>
                </div>
              </div>
            );
          },
        )}
      </div>

      {/* Recharts Analytics Charts Area */}
      <div
        id="dashboard-chart-export"
        className="order-5 grid grid-cols-1 lg:grid-cols-2 gap-6"
      >
        <div
          className={`border p-4 rounded-2xl shadow-xl space-y-3 min-h-80 transition-colors duration-300 ${isDarkMode ? "bg-linear-to-br from-[#25354a] via-[#2b3c53] to-[#214b49] border-[#334155]" : "bg-white border-slate-200"}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4
              className={`text-xs font-black uppercase ${isDarkMode ? "text-white" : "text-slate-900"}`}
            >
              Manual Comparison
            </h4>
            <button
              type="button"
              onClick={exportChartsPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-blue-500"
              title="Print chart values to PDF"
            >
              <FileDown size={13} /> Export PDF
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[10px] font-semibold sm:grid-cols-4">
            <label className="text-slate-400">
              Group
              <select
                value={manualGroupBy}
                onChange={(event) => {
                  const nextValue = event.target.value;
                  setManualGroupBy(nextValue);
                  if (nextValue === manualSeriesBy) {
                    setManualSeriesBy(
                      CHART_DIMENSIONS.find((item) => item.value !== nextValue)
                        ?.value || "status_app",
                    );
                  }
                }}
                className={`mt-1 w-full rounded-md border px-2 py-1.5 ${isDarkMode ? "border-slate-700 bg-slate-900/70 text-white" : "border-slate-200 bg-white text-slate-800"}`}
              >
                {CHART_DIMENSIONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-slate-400">
              Compare
              <select
                value={manualSeriesBy}
                onChange={(event) => {
                  const nextValue = event.target.value;
                  setManualSeriesBy(nextValue);
                  if (nextValue === manualGroupBy) {
                    setManualGroupBy(
                      CHART_DIMENSIONS.find((item) => item.value !== nextValue)
                        ?.value || "area",
                    );
                  }
                }}
                className={`mt-1 w-full rounded-md border px-2 py-1.5 ${isDarkMode ? "border-slate-700 bg-slate-900/70 text-white" : "border-slate-200 bg-white text-slate-800"}`}
              >
                {CHART_DIMENSIONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-slate-400">
              Chart
              <select
                value={manualChartType}
                onChange={(event) =>
                  setManualChartType(
                    event.target.value as "bar" | "donut" | "line",
                  )
                }
                className={`mt-1 w-full rounded-md border px-2 py-1.5 ${isDarkMode ? "border-slate-700 bg-slate-900/70 text-white" : "border-slate-200 bg-white text-slate-800"}`}
              >
                <option value="bar">3-D Stacked Bar</option>
                <option value="donut">Donut</option>
                <option value="line">Trend line</option>
              </select>
            </label>
            <label className="text-slate-400">
              Values
              <select
                value={manualChartValue}
                onChange={(event) =>
                  setManualChartValue(event.target.value as "count" | "percent")
                }
                className={`mt-1 w-full rounded-md border px-2 py-1.5 ${isDarkMode ? "border-slate-700 bg-slate-900/70 text-white" : "border-slate-200 bg-white text-slate-800"}`}
              >
                <option value="count">Count</option>
                <option value="percent">% of group</option>
              </select>
            </label>
          </div>
          <div
            id="dashboard-chart-export"
            className="h-64 w-full text-xs font-bold relative block"
          >
            {mounted && manualChartData.rows.length > 0 ? (
              <ResponsiveContainer width="100%" height={256}>
                {manualChartType === "donut" ? (
                  <PieChart>
                    <Pie
                      data={manualChartData.seriesNames.map((name) => ({
                        name,
                        value: manualChartData.rows.reduce(
                          (sum, row) => sum + (row[name] || 0),
                          0,
                        ),
                      }))}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="45%"
                      innerRadius={48}
                      outerRadius={76}
                      paddingAngle={2}
                      label={({ name, value }) =>
                        `${name}: ${value}${manualChartValue === "percent" ? "%" : ""}`
                      }
                    >
                      {manualChartData.seriesNames.map((name, index) => (
                        <Cell
                          key={name}
                          fill={CHART_COLORS[index % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <RechartsTooltip />
                    <RechartsLegend verticalAlign="bottom" height={24} />
                  </PieChart>
                ) : manualChartType === "line" ? (
                  <LineChart
                    data={manualChartData.rows}
                    margin={{ left: -20, right: 12, top: 14 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke={isDarkMode ? "#334155" : "#e2e8f0"}
                    />
                    <XAxis dataKey="name" stroke="#64748b" />
                    <YAxis stroke="#64748b" />
                    <RechartsTooltip />
                    <RechartsLegend />
                    {manualChartData.seriesNames.map((name, index) => (
                      <Line
                        key={name}
                        type="monotone"
                        dataKey={name}
                        stroke={CHART_COLORS[index % CHART_COLORS.length]}
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      >
                        <LabelList dataKey={name} position="top" fontSize={8} />
                      </Line>
                    ))}
                  </LineChart>
                ) : (
                  <BarChart
                    data={manualChartData.rows}
                    margin={{ left: -20, right: 12, top: 16, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke={isDarkMode ? "#334155" : "#e2e8f0"}
                    />
                    <XAxis dataKey="name" stroke="#64748b" />
                    <YAxis stroke="#64748b" />
                    <RechartsTooltip />
                    <RechartsLegend />
                    {manualChartData.seriesNames.map((name, index) => (
                      <Bar
                        key={name}
                        dataKey={name}
                        stackId="manual"
                        fill={CHART_COLORS[index % CHART_COLORS.length]}
                        shape={<ThreeDimensionalBar />}
                        isAnimationActive={false}
                      >
                        <LabelList
                          dataKey={name}
                          position="inside"
                          fill="#ffffff"
                          fontSize={9}
                        />
                      </Bar>
                    ))}
                  </BarChart>
                )}
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                ไม่มีข้อมูลสำหรับเงื่อนไขเปรียบเทียบนี้
              </div>
            )}
          </div>
        </div>

        <div
          className={`border p-4 rounded-2xl shadow-xl space-y-3 min-h-80 transition-colors duration-300 ${isDarkMode ? "bg-linear-to-br from-[#25354a] via-[#2b3c53] to-[#214b49] border-[#334155]" : "bg-white border-slate-200"}`}
        >
          <h4
            className={`text-xs font-black uppercase ${isDarkMode ? "text-white" : "text-slate-900"}`}
          >
            Employee Type Distribution
          </h4>
          <div className="h-56 w-full text-xs font-bold relative block">
            {mounted && totalCount > 0 ? (
              <ResponsiveContainer width="100%" height={224}>
                <PieChart>
                  <Pie
                    data={pieTypeData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={75}
                    paddingAngle={2}
                  >
                    {pieTypeData.map((e: any) => (
                      <Cell
                        key={e.name}
                        fill={(TYPE_COLORS as any)[e.name] || "#fff"}
                      />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    formatter={(value) => [
                      chartMode === "percent"
                        ? `${((Number(value) / totalCount) * 100).toFixed(1)}%`
                        : `${value} ราย`,
                      "สายงาน",
                    ]}
                  />
                  <RechartsLegend
                    verticalAlign="bottom"
                    height={24}
                    iconType="circle"
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full flex items-center justify-center text-slate-400 text-xs py-12">
                ไม่มีข้อมูลแสดงสถิติตามสายงาน
              </div>
            )}
          </div>
        </div>

        <div
          className={`border p-4 rounded-2xl shadow-xl space-y-2 lg:col-span-2 min-h-75 transition-colors duration-300 ${isDarkMode ? "bg-linear-to-br from-[#25354a] via-[#2b3c53] to-[#214b49] border-[#334155]" : "bg-white border-slate-200"}`}
        >
          <h4
            className={`text-xs font-black uppercase ${isDarkMode ? "text-white" : "text-slate-900"}`}
          >
            Trend line by Status and Month
          </h4>
          <div className="h-56 w-full text-xs font-bold relative block">
            {mounted && monthlyTimelineData.length > 0 ? (
              <ResponsiveContainer width="100%" height={224}>
                <LineChart
                  data={monthlyTimelineData}
                  margin={{ left: -20, right: 10, top: 10 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={isDarkMode ? "#1C2541" : "#e2e8f0"}
                  />
                  <XAxis dataKey="month" stroke="#64748b" />
                  <YAxis stroke="#64748b" />
                  <RechartsTooltip />
                  <RechartsLegend />
                  {Object.entries(STATUS_COLORS).map(([status, color]) => (
                    <Line
                      key={status}
                      type="monotone"
                      dataKey={status}
                      name={status}
                      stroke={color}
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      activeDot={{ r: 5 }}
                      isAnimationActive={false}
                    >
                      <LabelList dataKey={status} position="top" fontSize={8} />
                    </Line>
                  ))}
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full flex items-center justify-center text-slate-400 text-xs py-12">
                ไม่มีข้อมูลเส้นประวัติแนวโน้มตามเงื่อนไขตัวกรอง
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Data Table */}
      <div
        className={`order-6 border rounded-2xl shadow-2xl overflow-hidden transition-colors duration-300 ${isDarkMode ? "bg-[#0B132B] border-[#1C2541]" : "bg-white border-slate-200"}`}
      >
        <div
          className={`p-4 flex flex-col sm:flex-row items-center justify-between gap-4 border-b ${isDarkMode ? "bg-[#111A36]/40 border-[#222F54]" : "bg-slate-50 border-slate-200"}`}
        >
          <div className="relative w-full sm:w-80">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-slate-500">
              <Search size={14} />
            </span>
            <input
              type="text"
              value={searchTableTerm}
              onChange={(e) => {
                setSearchTableTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search by Full Name or Area Code..."
              className={`w-full border rounded-xl pl-9 pr-4 py-1.5 text-xs outline-none focus:border-blue-500/50 ${isDarkMode ? "bg-[#111A36] border-[#222F54] text-white" : "bg-white border-slate-200 text-slate-800"}`}
            />
          </div>
          <button
            onClick={handleExportExcel}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
          >
            <Download size={14} /> Export
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[11px] font-bold">
            <thead>
              <tr className="border-b border-blue-900 bg-blue-800 text-[10px] uppercase tracking-wider text-white">
                {[
                  "date_stamp",
                  "employee_id",
                  "fullname",
                  "area",
                  "area_code",
                  "role",
                  "version",
                  "status_app",
                ].map((f) => (
                  <th
                    key={f}
                    onClick={() => handleSortToggle(f)}
                    className={`px-5 py-3.5 cursor-pointer select-none transition-colors ${isDarkMode ? "hover:bg-slate-800/40" : "hover:bg-slate-200/60"}`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>{f.replace("_", " ")}</span>
                      <ArrowUpDown size={11} className="text-slate-500" />
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody
              className={`divide-y ${isDarkMode ? "divide-slate-800/40 text-slate-300" : "divide-slate-200 text-slate-600"}`}
            >
              {loading ? (
                <tr>
                  <td
                    colSpan={8}
                    className="text-center py-12 text-slate-500 font-bold animate-pulse"
                  >
                    กำลังดึงข้อมูลทำเนียบพนักงาน...
                  </td>
                </tr>
              ) : currentTableData.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-slate-500">
                    ไม่พบแถวข้อมูลในระบบตาราง หรือไม่ตรงตามพารามิเตอร์การกรอง
                    Filter
                  </td>
                </tr>
              ) : (
                currentTableData.map((item: any, idx) => (
                  <tr
                    key={item.id || idx}
                    className={`border-b border-blue-100 transition-colors ${idx % 2 === 0 ? (isDarkMode ? "bg-[#12213b] hover:bg-[#1a3152]" : "bg-white hover:bg-blue-50") : isDarkMode ? "bg-[#0c172b] hover:bg-[#1a3152]" : "bg-blue-50/80 hover:bg-blue-100/70"}`}
                  >
                    <td className="px-5 py-3 text-slate-500 font-mono">
                      {item.date_stamp || "-"}
                    </td>
                    <td
                      className={`px-5 py-3 font-mono ${isDarkMode ? "text-white" : "text-slate-900"}`}
                    >
                      {item.employee_id || "-"}
                    </td>
                    <td
                      className={`px-5 py-3 font-black ${isDarkMode ? "text-slate-200" : "text-slate-800"}`}
                    >
                      {item.fullname}
                    </td>
                    <td className="px-5 py-3 text-slate-400">
                      {item.area || "-"}
                    </td>
                    <td className="px-5 py-3 font-mono text-slate-400">
                      {canManageEmployees ? (
                        <select
                          aria-label={`กำหนดเขตให้ ${item.fullname || item.employee_id}`}
                          value={item.area_code || ""}
                          onChange={(event) =>
                            void updateEmployeeRecord(item, {
                              area_code: event.target.value || null,
                            })
                          }
                          className="rounded border border-[#414141] bg-[#171717] px-2 py-1 text-xs text-white"
                        >
                          <option value="">ไม่ระบุเขต</option>
                          {Array.from(
                            { length: 10 },
                            (_, index) =>
                              `K${String(index + 1).padStart(2, "0")}`,
                          ).map((area) => (
                            <option key={area} value={area}>
                              {area}
                            </option>
                          ))}
                        </select>
                      ) : (
                        item.area_code || "-"
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] ${isDarkMode ? "bg-[#1c2333] border-slate-800 text-slate-300" : "bg-slate-100 border-slate-200 text-slate-600"}`}
                      >
                        {item.role || "-"}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-500 font-mono">
                      {item.version || "-"}
                    </td>
                    <td className="px-5 py-3">
                      {canManageEmployees ? (
                        <select
                          aria-label={`เปลี่ยนสถานะ ${item.fullname || item.employee_id}`}
                          value={item.status_app || "รอลงงาน"}
                          onChange={(event) =>
                            void updateEmployeeRecord(item, {
                              status_app: event.target.value,
                            })
                          }
                          className="rounded-full border px-2 py-1 text-[10px] font-bold"
                          style={{
                            backgroundColor: `${STATUS_COLORS[item.status_app as keyof typeof STATUS_COLORS] || "#64748b"}15`,
                            color:
                              STATUS_COLORS[
                                item.status_app as keyof typeof STATUS_COLORS
                              ] || "#94a3b8",
                            borderColor: `${STATUS_COLORS[item.status_app as keyof typeof STATUS_COLORS] || "#64748b"}35`,
                          }}
                        >
                          {!STATUS_OPTIONS.includes(item.status_app) &&
                            item.status_app && (
                              <option value={item.status_app}>
                                {item.status_app}
                              </option>
                            )}
                          {STATUS_OPTIONS.map((status) => (
                            <option key={status} value={status}>
                              {status}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span
                          className="rounded-full border px-2 py-0.5 text-[10px] font-black"
                          style={{
                            backgroundColor: `${STATUS_COLORS[item.status_app as keyof typeof STATUS_COLORS] || "#64748b"}15`,
                            color:
                              STATUS_COLORS[
                                item.status_app as keyof typeof STATUS_COLORS
                              ] || "#94a3b8",
                            borderColor: `${STATUS_COLORS[item.status_app as keyof typeof STATUS_COLORS] || "#64748b"}35`,
                          }}
                        >
                          {item.status_app || "-"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div
          className={`p-4 border-t flex items-center justify-between text-[11px] font-bold text-slate-400 ${isDarkMode ? "bg-[#0f1526]/40 border-slate-800" : "bg-slate-50 border-slate-200"}`}
        >
          <span>
            Showing {indexOfFirstRow + 1}-
            {Math.min(indexOfLastRow, sortedTableRows.length)} of{" "}
            {sortedTableRows.length} รายการ
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={currentPage === 1}
              className={`px-2 py-1 rounded-lg border cursor-pointer disabled:opacity-40 text-white ${isDarkMode ? "bg-[#1C2541] border-slate-700/60" : "bg-slate-200 border-slate-300 text-slate-700"}`}
            >
              ‹
            </button>
            <span
              className={`px-3 py-1 rounded-lg border font-mono ${isDarkMode ? "bg-[#111A36] border-[#222F54] text-white" : "bg-white border-slate-200 text-slate-800"}`}
            >
              {currentPage} / {totalPagesCount || 1}
            </span>
            <button
              onClick={() =>
                setCurrentPage((p) => Math.min(p + 1, totalPagesCount))
              }
              disabled={currentPage === totalPagesCount}
              className={`px-2 py-1 rounded-lg border cursor-pointer disabled:opacity-40 text-white ${isDarkMode ? "bg-[#1C2541] border-slate-700/60" : "bg-slate-200 border-slate-300 text-slate-700"}`}
            >
              ›
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
