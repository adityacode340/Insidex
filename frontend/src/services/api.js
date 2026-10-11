
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";

async function apiRequest(endpoint, options = {}) {
    const token = localStorage.getItem("insidexToken");
    const response = await fetch(
        `${API_BASE_URL}${endpoint}`,
        {
            ...options,
            headers: {
                "Content-Type": "application/json",
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
                ...(options.headers || {})
            }
        }
    );

    let data = {};

    try {
        data = await response.json();
    } catch {
        // Response did not contain JSON
    }

    if (!response.ok) {
        if (response.status === 401 && endpoint !== "/auth/login") {
            localStorage.removeItem("insidexToken");
            localStorage.removeItem("insidexUser");
            window.location.assign("/login");
        }
        throw new Error(
            data.message || `Request failed with status ${response.status}`
        );
    }

    return data;
}


// Backend health
export async function checkBackend() {
    return apiRequest("/health");
}


// Activities
export async function getActivities(limit = 30) {
    return apiRequest(`/activities?limit=${limit}`);
}

export async function login(email, password, role) {
    return apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password, role })
    });
}

export async function getDevices() {
    return apiRequest("/devices");
}

export async function getDashboard() {
    return apiRequest("/dashboard");
}

export async function getRiskSummary() {
    return apiRequest("/risk");
}


// Alerts
export async function getAlerts() {
    return apiRequest("/alerts");
}

export async function updateAlertStatus(alertId, status) {
    return apiRequest(`/alerts/${alertId}/status`, {
        method: "PUT",
        body: JSON.stringify({ status })
    });
}


// Risk
export async function getUserRisk(userId, days = 7) {
    return apiRequest(`/risk/${userId}?days=${days}`);
}

export async function getUserBehavior(userId, days = 7) {
    return apiRequest(`/risk/${userId}/behavior?days=${days}`);
}


// Users
export async function getUsers() {
    return apiRequest("/users");
}

export async function getMyAccount() {
    return apiRequest("/users/me");
}

export async function getMyDashboard(page = 1, limit = 50) {
    return apiRequest(`/me/dashboard?page=${page}&limit=${limit}`);
}

export async function getUser(userId) {
    return apiRequest(`/users/${userId}`);
}

export async function createUser(user) {
    return apiRequest("/users", { method: "POST", body: JSON.stringify(user) });
}

export async function getIncidents() {
    return apiRequest("/incidents");
}

export async function createIncident(incident) {
    return apiRequest("/incidents", { method: "POST", body: JSON.stringify(incident) });
}

export async function updateIncidentStatus(incidentId, status) {
    return apiRequest(`/incidents/${incidentId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
    });
}

export async function getReport({ type, start, end }) {
    const query = new URLSearchParams({ type, start, end });
    return apiRequest(`/reports?${query.toString()}`);
}
