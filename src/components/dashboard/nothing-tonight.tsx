import Link from "next/link";

export function NothingTonight({
  href,
  label,
  message = "Nothing on tonight.",
}: {
  href: string;
  label: string;
  message?: string;
}) {
  return (
    <p className="border-b border-rule py-5 text-body text-ink">
      {message}{" "}
      <Link
        href={href}
        className="inline-flex min-h-9 items-center text-signal underline decoration-rule-strong underline-offset-4 pointer-coarse:min-h-11"
      >
        Next is {label}
      </Link>
    </p>
  );
}
