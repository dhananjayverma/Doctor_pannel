"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiGet, apiPatch } from "@/lib/api";
import { initializeSocket, getSocket, onSocketEvent, offSocketEvent } from "@/lib/socket";
import DashboardLayout from "@/components/DashboardLayout";

interface Appointment {
  _id: string;
  patientId: string;
  patientName: string;
  age: number;
  issue: string;
  scheduledAt: string;
  status: string;
  channel: string;
  patient?: { name: string; phone?: string };
  hospital?: { name: string };
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [token, setToken] = useState<string | null>(null);
  const [todayAppointments, setTodayAppointments] = useState<Appointment[]>([]);
  const [pendingAppointments, setPendingAppointments] = useState<Appointment[]>([]);
  const [stats, setStats] = useState({
    today: 0,
    pending: 0,
    confirmed: 0,
    completed: 0,
  });
  const [isOnline, setIsOnline] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const storedUser = localStorage.getItem("user");
      const storedToken = localStorage.getItem("token");
      
      if (!storedUser || !storedToken) {
        router.replace("/");
        return;
      }
      
      const userData = JSON.parse(storedUser);
      setUser(userData);
      setToken(storedToken);
      setIsOnline(userData.status === "AVAILABLE" || !userData.status);
      initializeSocket(storedToken);
    }
  }, [router]);

  // Listen for real-time notifications
  useEffect(() => {
    if (!token || !user?.id) return;

    const socket = getSocket();
    if (!socket) return;

    const handleNewNotification = () => {
      // Refresh dashboard data when new notification arrives
      fetchDashboardData();
    };

    const handleNewAppointment = () => {
      // Refresh appointments when new appointment is created
      fetchDashboardData();
    };

    onSocketEvent("notification:new", handleNewNotification);
    onSocketEvent("appointment:created", handleNewAppointment);
    onSocketEvent("appointment:statusUpdated", handleNewNotification);
    
    return () => {
      offSocketEvent("notification:new", handleNewNotification);
      offSocketEvent("appointment:created", handleNewAppointment);
      offSocketEvent("appointment:statusUpdated", handleNewNotification);
    };
  }, [token, user?.id]);

  const fetchDashboardData = async () => {
    if (!token || !user?.id) {
        setLoading(false);
        return;
      }
      
      try {
      const [allAppointments] = await Promise.all([
        apiGet<Appointment[]>(`/api/appointments?doctorId=${user.id}`).catch(() => []),
      ]);

      const appointments = Array.isArray(allAppointments) ? allAppointments : [];
      
      // Get today's date range
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const tomorrow = new Date(todayStart);
      tomorrow.setDate(tomorrow.getDate() + 1);

      // Filter today's appointments
      const todayAppts = appointments.filter((apt) => {
        const aptDate = new Date(apt.scheduledAt);
        return aptDate >= todayStart && aptDate < tomorrow && apt.status !== "CANCELLED";
      });

      // Filter pending appointments
      const pending = appointments.filter((apt) => apt.status === "PENDING");

      // Enrich with patient and hospital data
      const enrichedToday = await Promise.all(
        todayAppts.map(async (apt) => {
          try {
            const [patient, hospital] = await Promise.all([
              apiGet(`/api/users/${apt.patientId}`).catch(() => null),
              apt.hospitalId ? apiGet(`/api/master/hospitals/${apt.hospitalId}`).catch(() => null) : null,
            ]);
            return { ...apt, patient, hospital };
          } catch {
            return apt;
          }
        })
      );

      const enrichedPending = await Promise.all(
        pending.map(async (apt) => {
          try {
            const [patient, hospital] = await Promise.all([
              apiGet(`/api/users/${apt.patientId}`).catch(() => null),
              apt.hospitalId ? apiGet(`/api/master/hospitals/${apt.hospitalId}`).catch(() => null) : null,
            ]);
            return { ...apt, patient, hospital };
          } catch {
            return apt;
          }
        })
      );

      setTodayAppointments(enrichedToday);
      setPendingAppointments(enrichedPending);

        setStats({
        today: todayAppts.length,
        pending: pending.length,
        confirmed: appointments.filter((apt) => apt.status === "CONFIRMED").length,
        completed: appointments.filter((apt) => apt.status === "COMPLETED").length,
        });
      } catch (error: any) {
      console.error("Error fetching dashboard data:", error);
      } finally {
        setLoading(false);
      }
    };

  useEffect(() => {
    if (!token || !user?.id) return;
    fetchDashboardData();
  }, [token, user?.id]);

  // Listen for real-time updates
  useEffect(() => {
    if (!token || !user?.id) return;

    const socket = getSocket();
    if (!socket) return;

    const handleAppointmentUpdate = () => {
      fetchDashboardData();
    };

    onSocketEvent("appointment:created", handleAppointmentUpdate);
    onSocketEvent("appointment:statusUpdated", handleAppointmentUpdate);
    
    return () => {
      offSocketEvent("appointment:created", handleAppointmentUpdate);
      offSocketEvent("appointment:statusUpdated", handleAppointmentUpdate);
    };
  }, [token, user?.id]);

  const toggleStatus = async () => {
    if (!token || !user?.id) return;
    
    try {
      const newStatus = isOnline ? "OFFLINE" : "AVAILABLE";
      await apiPatch(`/api/users/${user.id}`, { status: newStatus });
      setIsOnline(!isOnline);
      const updatedUser = { ...user, status: newStatus };
      setUser(updatedUser);
      localStorage.setItem("user", JSON.stringify(updatedUser));
    } catch (error: any) {
      alert("Failed to update status: " + (error.message || "Unknown error"));
    }
  };

  const handleAcceptAppointment = async (appointmentId: string) => {
    try {
      await apiPatch(`/api/appointments/${appointmentId}/status`, { status: "CONFIRMED" });
      fetchDashboardData();
      alert("Appointment accepted successfully!");
    } catch (error: any) {
      alert("Failed to accept appointment: " + (error.message || "Unknown error"));
    }
  };

  const handleRejectAppointment = async (appointmentId: string) => {
    const reason = prompt("Please provide a reason for rejection:");
    if (!reason) return;
    
    try {
      await apiPatch(`/api/appointments/${appointmentId}/cancel`, {
        cancellationReason: reason,
      });
      fetchDashboardData();
      alert("Appointment rejected successfully!");
    } catch (error: any) {
      alert("Failed to reject appointment: " + (error.message || "Unknown error"));
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (loading) {
    return (
      <DashboardLayout title="Doctor Dashboard" description="Loading your dashboard...">
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-blue-600 border-r-transparent"></div>
            <p className="mt-4 text-gray-600">Loading...</p>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      title="Doctor Dashboard"
      description={`Welcome back, Dr. ${user?.name || "Doctor"}`}
    >
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Status Toggle & Quick Stats */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {/* Online/Offline Status */}
          <div className="rounded-lg border border-gray-300 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-gray-600">Status</p>
                <p className={`text-2xl font-bold ${isOnline ? "text-green-600" : "text-gray-400"}`}>
                  {isOnline ? "🟢 Online" : "⚫ Offline"}
                </p>
              </div>
              <button
                onClick={toggleStatus}
                className={`rounded-lg px-4 py-2 text-sm font-semibold text-white shadow-sm ${
                  isOnline
                    ? "bg-gray-600 hover:bg-gray-700"
                    : "bg-green-600 hover:bg-green-700"
                }`}
              >
                {isOnline ? "Go Offline" : "Go Online"}
              </button>
            </div>
          </div>

          {/* Today's Appointments */}
          <div className="rounded-lg border border-gray-300 bg-white p-6 shadow-sm">
            <div className="flex items-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-blue-50">
                <span className="text-2xl">📅</span>
              </div>
              <div className="ml-4">
                <p className="text-sm font-semibold text-gray-600">Today's Appointments</p>
                <p className="text-2xl font-bold text-gray-900">{stats.today}</p>
              </div>
            </div>
          </div>

          {/* Pending Approvals */}
          <div className="rounded-lg border border-gray-300 bg-white p-6 shadow-sm">
            <div className="flex items-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-yellow-50">
                <span className="text-2xl">⏳</span>
              </div>
              <div className="ml-4">
                <p className="text-sm font-semibold text-gray-600">Pending Approvals</p>
                <p className="text-2xl font-bold text-gray-900">{stats.pending}</p>
              </div>
            </div>
          </div>

          {/* Completed */}
          <div className="rounded-lg border border-gray-300 bg-white p-6 shadow-sm">
            <div className="flex items-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-green-50">
                <span className="text-2xl">✅</span>
              </div>
              <div className="ml-4">
                <p className="text-sm font-semibold text-gray-600">Completed</p>
                <p className="text-2xl font-bold text-gray-900">{stats.completed}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Pending Appointments - Quick Actions */}
        {pendingAppointments.length > 0 && (
          <div className="rounded-lg border border-gray-300 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">Pending Approvals</h2>
              <Link
                href="/appointments?filter=pending"
                className="text-sm font-semibold text-blue-900 hover:text-blue-800"
              >
                View All →
              </Link>
            </div>
            <div className="space-y-3">
              {pendingAppointments.slice(0, 3).map((appointment) => (
                <div
                  key={appointment._id}
                  className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  <div className="flex-1">
                    <h3 className="font-semibold text-gray-900">{appointment.patientName}</h3>
                    <p className="text-sm text-gray-600">
                      Age: {appointment.age} | {appointment.issue}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      {new Date(appointment.scheduledAt).toLocaleDateString()} at{" "}
                      {formatTime(appointment.scheduledAt)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleAcceptAppointment(appointment._id)}
                      className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-green-700"
                    >
                      Accept
                    </button>
                    <button
                      onClick={() => handleRejectAppointment(appointment._id)}
                      className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-red-700"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Today's Appointments */}
        {todayAppointments.length > 0 && (
          <div className="rounded-lg border border-gray-300 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">Today's Appointments</h2>
              <Link
                href="/appointments"
                className="text-sm font-semibold text-blue-900 hover:text-blue-800"
              >
                View All →
              </Link>
            </div>
            <div className="space-y-3">
              {todayAppointments.map((appointment) => (
                <div
                  key={appointment._id}
                  className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="font-semibold text-gray-900">{appointment.patientName}</h3>
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-semibold ${
                          appointment.status === "CONFIRMED"
                            ? "bg-green-100 text-green-800"
                            : "bg-yellow-100 text-yellow-800"
                        }`}
                      >
                        {appointment.status}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600">
                      {appointment.issue} | {appointment.channel === "VIDEO" ? "Online" : "Offline"}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      {formatTime(appointment.scheduledAt)}
                      {appointment.hospital && ` | ${appointment.hospital.name}`}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {appointment.status === "CONFIRMED" && (
                      <Link
                        href={`/consultation/${appointment._id}`}
                        className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"
                      >
                        Start Consultation
                      </Link>
                    )}
                    <Link
                      href={`/patients/${appointment.patientId}`}
                      className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 shadow-sm"
                    >
                      View History
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quick Actions */}
        <div className="rounded-lg border border-gray-300 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-gray-900 mb-4">Quick Actions</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Link
              href="/appointments"
              className="rounded-lg border border-gray-300 bg-white p-4 transition-all hover:bg-gray-50 hover:shadow-sm"
            >
              <h3 className="font-semibold text-gray-900">📅 Manage Appointments</h3>
              <p className="mt-1 text-sm text-gray-600">Accept, reject, or reschedule</p>
            </Link>
            <Link
              href="/schedule"
              className="rounded-lg border border-gray-300 bg-white p-4 transition-all hover:bg-gray-50 hover:shadow-sm"
            >
              <h3 className="font-semibold text-gray-900">⏰ Set Availability</h3>
              <p className="mt-1 text-sm text-gray-600">Manage your schedule</p>
            </Link>
            <Link
              href="/news"
              className="rounded-lg border border-gray-300 bg-white p-4 transition-all hover:bg-gray-50 hover:shadow-sm"
            >
              <h3 className="font-semibold text-gray-900">🔔 Notifications</h3>
              <p className="mt-1 text-sm text-gray-600">Check updates</p>
            </Link>
            <Link
              href="/settings/mfa"
              className="rounded-lg border border-gray-300 bg-white p-4 transition-all hover:bg-gray-50 hover:shadow-sm"
            >
              <h3 className="font-semibold text-gray-900">🔐 Security</h3>
              <p className="mt-1 text-sm text-gray-600">Setup MFA</p>
            </Link>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
