/*
This file is part of the Notesnook project (https://notesnook.com/)

Copyright (C) 2023 Streetwriters (Private) Limited

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program.  If not, see <http://www.gnu.org/licenses/>.
*/

import { strings } from "@notesnook/intl";
import { SubscriptionPlan } from "@notesnook/core";
import {
  ComparePlans,
  FeaturedOn,
  Footer,
  PlansList,
  TestimonialsCarousel
} from "../dialogs/buy-dialog/plan-list";
import { FlexScrollContainer } from "../components/scroll-container";
import { Flex, Text, Button, Image, Box } from "@notesnook/ui";
import { useStore as useUserStore } from "../stores/user-store";
import { useStore as useThemeStore } from "../stores/theme-store";
import { useEffect } from "react";
import { getQueryParams, hardNavigate } from "../navigation";
import { isUserSubscribed } from "../hooks/use-is-user-premium";
import { ArrowUp, CaretRight, Lightning } from "../components/icons";
import Star from "../assets/star.svg";
import PlansFooter from "../assets/plans-footer.svg";

function Plans() {
  const user = useUserStore((store) => store.user);

  useEffect(() => {
    useUserStore.getState().init();
  }, []);

  if (isUserSubscribed(user)) {
    openURL("/");
    return null;
  }

  return (
    <Flex
      id="app"
      bg="background-secondary"
      sx={{
        overflow: "hidden",
        flexDirection: "column",
        height: "100%",
        postion: "relative"
      }}
    >
      <Flex variant="columnFill" sx={{ overflowY: "hidden" }}>
        <FlexScrollContainer>
          <Flex
            sx={{
              position: "relative",
              flexDirection: "column",
              alignItems: "center",
              p: "spacing14",
              gap: "spacing6"
            }}
          >
            <Image
              src={Star}
              sx={{
                position: "absolute",
                top: 72,
                left: 146,
                width: "43px",
                height: "43px"
              }}
            />
            <Image
              src={Star}
              sx={{
                position: "absolute",
                top: 61,
                left: 959,
                width: "25px",
                height: "25px"
              }}
            />
            <Image
              src={Star}
              sx={{
                position: "absolute",
                top: 229,
                right: 18,
                width: "43px",
                height: "43px"
              }}
            />
            <Image
              src={Star}
              sx={{
                position: "absolute",
                bottom: -30,
                right: 73,
                width: "64px",
                height: "64px"
              }}
            />
            <Button
              data-test-id="close-plans"
              onClick={() => openURL("/")}
              variant="new_bordered"
              sx={{
                background: "background",
                position: "absolute",
                top: 80,
                right: 80
              }}
            >
              {strings.skip()}
              <CaretRight size={16} color="heading" />
            </Button>
            <Flex
              sx={{
                flexDirection: "column",
                alignItems: "center",
                gap: "spacing6"
              }}
            >
              <Text
                id="select-plan"
                variant="heading"
                sx={{ fontSize: "display", textAlign: "center" }}
              >
                {strings.notesnookPlansTitle()}
              </Text>
              <Text
                variant="body"
                sx={{
                  fontSize: "body",
                  color: "paragraph",
                  textAlign: "center",
                  fontWeight: 400
                }}
              >
                {strings.notesnookPlansDesc[0]()}
                <br />
                {strings.notesnookPlansDesc[1]()}
              </Text>
            </Flex>
            <PlansList
              recommendedPlan={SubscriptionPlan.PRO}
              onPlanSelected={(plan) => {
                const url = new URLSearchParams({
                  plan: Buffer.from(JSON.stringify(plan)).toString("base64")
                });
                hardNavigate(`/checkout`, url.toString());
              }}
            />
          </Flex>
          <FeaturedOn />
          <Flex
            sx={{
              flexDirection: "column",
              flex: 1
            }}
          >
            <ComparePlans />
            <TestimonialsCarousel />
            <Footer />
            <PlansCTA />
          </Flex>
        </FlexScrollContainer>
      </Flex>
    </Flex>
  );
}

function PlansCTA() {
  const colorScheme = useThemeStore((store) => store.colorScheme);
  const darkTheme = useThemeStore((store) => store.darkTheme);
  const lightTheme = useThemeStore((store) => store.lightTheme);
  const inverseBackground =
    colorScheme === "dark"
      ? lightTheme.scopes.base.primary.background
      : darkTheme.scopes.base.primary.background;
  const inverseHeading =
    colorScheme === "dark"
      ? lightTheme.scopes.base.primary.heading
      : darkTheme.scopes.base.primary.heading;
  const inverseParagraph =
    colorScheme === "dark"
      ? lightTheme.scopes.base.primary.paragraph
      : "#FFFFFF";
  const inverseLink =
    colorScheme === "dark"
      ? lightTheme.scopes.base.primary.paragraph
      : darkTheme.scopes.base.primary.paragraph;
  const inverseAccentForeground =
    colorScheme === "dark"
      ? lightTheme.scopes.base.primary.accentForeground
      : darkTheme.scopes.base.primary.accentForeground;
  const inverseBorder =
    colorScheme === "dark"
      ? lightTheme.scopes.base.primary.border
      : darkTheme.scopes.base.primary.border;
  const inverseParagraphSecondary =
    colorScheme === "dark"
      ? lightTheme.scopes.base.secondary.paragraph
      : darkTheme.scopes.base.secondary.paragraph;

  return (
    <Flex
      sx={{
        position: "relative",
        overflow: "hidden",
        background: inverseBackground,
        flexDirection: "column",
        flexShrink: 0,
        minHeight: "480px"
      }}
    >
      <Flex
        sx={{
          flex: 1,
          px: "spacing14",
          pt: "spacing7"
        }}
      >
        <Image
          src={PlansFooter}
          alt=""
          sx={{
            position: "absolute",
            top: 0,
            right: 100,
            scale: 1.6,
            width: "572",
            height: "100%",
            display: ["none", "block"]
          }}
        />
        <Flex
          sx={{
            position: "relative",
            flexDirection: "column",
            alignItems: "flex-start",
            justifyContent: "center",
            gap: "spacing6",
            zIndex: 1
          }}
        >
          <Flex
            sx={{
              alignItems: "center",
              gap: "spacing4",
              borderRadius: "radius2",
              px: "spacing3",
              py: "spacing1",
              outline: "1px solid var(--border)",
              outlineOffset: "-1px"
            }}
          >
            <Lightning size={15} color={inverseAccentForeground} />
            <Text
              sx={{
                color: inverseAccentForeground,
                fontSize: "body",
                whiteSpace: "nowrap"
              }}
            >
              {strings.unlockFullPowerOfNotesnook().toUpperCase()}
            </Text>
          </Flex>
          <Flex
            sx={{
              flexDirection: "column",
              gap: "spacing7"
            }}
          >
            <Flex
              sx={{
                flexDirection: "column",
                alignItems: "flex-start",
                gap: "spacing1",
                maxWidth: "652px"
              }}
            >
              <Text
                sx={{
                  fontSize: "display",
                  fontWeight: 600,
                  color: inverseHeading
                }}
              >
                {strings.notesDeserveMoreThanStorage()}
              </Text>
              <Text
                sx={{
                  color: inverseParagraph,
                  fontSize: "body"
                }}
              >
                {strings.notesDeserveMoreThanStorageDesc()}
              </Text>
            </Flex>
            <Button
              onClick={() =>
                document
                  .getElementById("select-plan")
                  ?.scrollIntoView({ behavior: "smooth" })
              }
              variant="new_accent"
              sx={{ alignSelf: "flex-start" }}
            >
              {strings.chooseYourPlan()}
              <ArrowUp size={16} color="accentForeground" />
            </Button>
          </Flex>
        </Flex>
      </Flex>
      <Flex
        sx={{
          alignItems: "flex-start",
          borderTop: "1px solid",
          borderColor: inverseBorder,
          flexDirection: "column",
          mx: "spacing14",
          py: "spacing8",
          position: "relative",
          zIndex: 1
        }}
      >
        <Flex
          sx={{
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%"
          }}
        >
          <Flex sx={{ alignItems: "center", gap: "spacing4" }}>
            <Text
              aria-hidden="true"
              sx={{
                color: inverseParagraphSecondary,
                fontSize: "body"
              }}
            >
              ©
            </Text>
            <Text
              sx={{
                color: inverseParagraphSecondary,
                fontSize: "body",
                whiteSpace: "nowrap"
              }}
            >
              2026 Streetwriters (Private) Ltd.
            </Text>
          </Flex>
          <Flex sx={{ gap: "spacing7" }}>
            <Text
              as="a"
              href="https://notesnook.com/privacy"
              target="_blank"
              rel="noreferrer"
              sx={{
                color: inverseLink,
                fontSize: "body",
                textDecoration: "none",
                whiteSpace: "nowrap"
              }}
            >
              {strings.privacyPolicy()}
            </Text>
            <Text
              as="a"
              href="https://notesnook.com/terms"
              target="_blank"
              rel="noreferrer"
              sx={{
                color: inverseLink,
                fontSize: "body",
                textDecoration: "none",
                whiteSpace: "nowrap"
              }}
            >
              {strings.tos()}
            </Text>
          </Flex>
        </Flex>
      </Flex>
    </Flex>
  );
}

export default Plans;

function openURL(url: string) {
  const queryParams = getQueryParams();
  const redirect = queryParams?.redirect;
  hardNavigate(redirect || url);
}
