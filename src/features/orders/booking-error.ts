type DatabaseErrorLike = {
  code?: unknown;
  message?: unknown;
};

export type BookingCreationFailure = {
  message: string;
  status: number;
};

export function getBookingCreationFailure(error: unknown): BookingCreationFailure {
  const databaseError = error && typeof error === "object" ? error as DatabaseErrorLike : null;
  const message = typeof databaseError?.message === "string"
    ? databaseError.message
    : error instanceof Error
      ? error.message
      : "";

  if (message.includes("booking does not match confirmed quote")) {
    return {
      message: "Your delivery details or payment choice changed after the price was created. Refresh the secure price and try again.",
      status: 409,
    };
  }

  if (message.includes("quote link is invalid or expired") || message.includes("quote is missing or expired")) {
    return {
      message: "This secure price has expired. Refresh the price and try again.",
      status: 409,
    };
  }

  if (message.includes("quote has already been used") || message.includes("confirmed quote has already been used")) {
    return {
      message: "This secure price has already been used. Request a new price before trying again.",
      status: 409,
    };
  }

  return {
    message: "Booking could not be created. Please try again.",
    status: 400,
  };
}
