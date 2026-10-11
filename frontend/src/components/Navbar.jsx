import { readSignedInUser } from "./AuthGuard";

function Navbar() {
  const user = readSignedInUser();
  const initials = user?.name?.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "U";
  return (
    <header className="navbar">
      <div>
        <h2>Security Console</h2>
        <p>INSIDEX Monitoring System</p>
      </div>

      <div className="navbar-user">
        <div className="user-info">
          <strong>{user?.name || "Signed-in user"}</strong>
          <span>{user?.role || "User"}</span>
        </div>

        <div className="user-avatar">
          {initials}
        </div>
      </div>
    </header>
  );
}

export default Navbar;
