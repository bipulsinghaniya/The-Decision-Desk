import { GoogleLogin } from "@react-oauth/google";
import Button from "./Button";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";
const isGoogleConfigured =
  Boolean(GOOGLE_CLIENT_ID) &&
  !GOOGLE_CLIENT_ID.includes("replace_with") &&
  !GOOGLE_CLIENT_ID.includes("placeholder");

export default function GoogleSignInButton({ onCredential, onError, disabled = false }) {
  if (!isGoogleConfigured) {
    return (
      <Button
        variant="secondary"
        className="google"
        disabled={disabled}
        onClick={() =>
          onError?.("Google sign-in is not configured yet. Set VITE_GOOGLE_CLIENT_ID locally.")
        }
      >
        <b>G</b> Continue with Google
      </Button>
    );
  }

  return (
    <div className="google-wrap" aria-disabled={disabled}>
      <GoogleLogin
        onSuccess={(response) => {
          if (response?.credential) {
            onCredential(response.credential);
          } else {
            onError?.("Google sign-in did not return a credential.");
          }
        }}
        onError={() => onError?.("Google sign-in failed. Please try again.")}
        theme="filled_black"
        size="large"
        shape="rectangular"
        text="continue_with"
        width="380"
      />
    </div>
  );
}
