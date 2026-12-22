import { initialsOf } from "@/components/kokonutui/account-menu";
import { cn } from "@/lib/utils";

/** A contact's or teammate's photo, or their initials on the soft brand tint. */
export function PersonAvatar({
  name,
  src,
  className,
}: {
  name: string;
  src?: string | null;
  className?: string;
}) {
  // A bare phone number has no initials worth showing.
  const label = /\p{L}/u.test(name) ? initialsOf(name) : "#";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-primary-soft text-sm font-medium text-primary select-none",
        className,
      )}
    >
      {label}
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          alt=""
          className="absolute inset-0 size-full object-cover"
          src={src}
        />
      ) : null}
    </span>
  );
}
