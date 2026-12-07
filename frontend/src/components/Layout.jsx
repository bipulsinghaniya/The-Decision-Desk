import Footer from "./Footer";
import TopNavbar from "./TopNavbar";

export default function Layout({ children }) {
  return (
    <div className="app-shell">
      <TopNavbar />
      <main className="wrap app-main">{children}</main>
      <Footer />
    </div>
  );
}
