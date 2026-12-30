import type { Prisma } from "@prisma/client";
import type { AuthUserDto, UpdateProfileInput } from "@repo/shared";
import { prisma } from "../../config/prisma.js";
import { toAuthUserDto } from "../auth/auth.utils.js";
import { invalidatePublicDealersCache } from "../dealers/dealers.service.js";

export async function updateCurrentUserProfile(
  userId: string,
  input: UpdateProfileInput,
): Promise<AuthUserDto> {
  const data: Prisma.UserUpdateInput = {};

  if (input.fullName !== undefined) {
    data.fullName = input.fullName;
  }

  if (input.phone !== undefined) {
    data.phone = input.phone;
  }

  if (input.themePreference !== undefined) {
    data.themePreference = input.themePreference;
  }

  if (input.languagePreference !== undefined) {
    data.languagePreference = input.languagePreference;
  }

  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data,
    include: {
      dealerProfile: true,
    },
  });

  if (updatedUser.dealerProfile?.isVerified) {
    await invalidatePublicDealersCache();
  }

  return toAuthUserDto(updatedUser);
}
