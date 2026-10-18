import "../App.css";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import { readSignedInUser } from "../components/AuthGuard";

function Profile() {
  const user = readSignedInUser();
  const role = user?.role === "admin" ? "Administrator" : "Employee";

  return <div><Sidebar /><main><Navbar /><div className="page-content account-page">
    <div className="account-page-heading"><div><h1>My profile</h1><p>Account details for the user currently signed in to InsideX.</p></div><span className="account-role-badge">{role}</span></div>
    <section className="reusable-panel profile-panel" aria-labelledby="profile-details-title">
      <div className="profile-identity"><span className="profile-avatar">{user?.name?.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "U"}</span><div><h2 id="profile-details-title">{user?.name || "Signed-in user"}</h2><p>{user?.email || "No email is available for this account."}</p></div></div>
      <div className="profile-fields"><div><span>Full name</span><strong>{user?.name || "Not available"}</strong></div><div><span>Email address</span><strong>{user?.email || "Not available"}</strong></div><div><span>Account type</span><strong>{role}</strong></div></div>
      <p className="profile-readonly-note">Profile details are managed by your InsideX administrator and are shown here for reference.</p>
    </section>
  </div></main></div>;
}

export default Profile;
