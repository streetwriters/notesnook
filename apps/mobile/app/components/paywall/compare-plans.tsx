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

import { getFeaturesTable } from "@notesnook/common";
import { strings } from "@notesnook/intl";
import { useThemeColors } from "@notesnook/theme";
import React from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
//@ts-ignore
import usePricingPlans from "../../hooks/use-pricing-plans";
import { AppFontSize } from "../../utils/size";
import AppIcon from "../ui/AppIcon";
import { Button } from "../ui/button";
import Heading from "../ui/typography/heading";
import Paragraph from "../ui/typography/paragraph";
import { Steps } from "./common";
import { Radius, Spacing } from "../../common/design/spacing";

const FEATURE_COLUMN_WIDTH = 120;
const PLAN_COLUMN_WIDTH = 84;

export const ComparePlans = React.memo(
  (props: {
    pricingPlans?: ReturnType<typeof usePricingPlans>;
    setStep: (step: number) => void;
  }) => {
    const { colors } = useThemeColors();
    const { width } = useWindowDimensions();
    const isTablet = width > 600;

    return (
      <ScrollView
        horizontal
        style={{
          width: isTablet ? "100%" : undefined,
          paddingLeft: Spacing.LEVEL_3
        }}
        contentContainerStyle={{
          flexDirection: "column"
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            width: "100%"
          }}
        >
          {[
            { id: "features", title: strings.features() },
            { id: "free", title: strings.planMetadataFree() },
            { id: "essential", title: strings.planMetadataEssential() },
            { id: "pro", title: strings.planMetadataPro() },
            { id: "believer", title: strings.planMetadataBeliever() }
          ].map((column, index) => (
            <View
              key={column.id}
              style={{
                width: index === 0 ? FEATURE_COLUMN_WIDTH : PLAN_COLUMN_WIDTH,
                paddingHorizontal: Spacing.LEVEL_1,
                paddingVertical: Spacing.LEVEL_2,
                backgroundColor:
                  index === 0 ? colors.secondary.background : undefined,
                borderBottomWidth: index === 0 ? 1 : undefined,
                borderBottomColor: colors.primary.border
              }}
            >
              <Heading size={AppFontSize.sm}>{column.title}</Heading>
            </View>
          ))}
        </View>

        {getFeaturesTable().map((item, keyIndex) => {
          return (
            <View
              key={`${item[0] + item[1]}`}
              style={{
                flexDirection: "row",
                width: "100%"
              }}
            >
              {item.map((featureItem, index) => (
                <View
                  style={{
                    width:
                      index === 0 ? FEATURE_COLUMN_WIDTH : PLAN_COLUMN_WIDTH,
                    paddingHorizontal: Spacing.LEVEL_1,
                    paddingVertical: Spacing.LEVEL_2,
                    backgroundColor:
                      index === 0 ? colors.secondary.background : undefined,
                    justifyContent: "center",
                    borderBottomWidth: index === 0 ? 1 : undefined,
                    borderBottomColor: colors.primary.border
                  }}
                  key={item[0] + index}
                >
                  {typeof featureItem === "string" ? (
                    <Heading size={AppFontSize.sm}>
                      {featureItem as string}
                    </Heading>
                  ) : (
                    <>
                      {typeof featureItem.caption === "string" ||
                      typeof featureItem.caption === "number" ? (
                        <Paragraph fontSize="XS" color={colors.primary.heading}>
                          {featureItem.caption === "infinity"
                            ? "∞"
                            : featureItem.caption}
                        </Paragraph>
                      ) : typeof featureItem.caption === "boolean" ? (
                        <>
                          {featureItem.caption === true ? (
                            <AppIcon
                              color={colors.primary.accent}
                              size={16}
                              name="check"
                              iconFamily="notesnook"
                            />
                          ) : (
                            <Paragraph color={colors.secondary.paragraph}>
                              -
                            </Paragraph>
                          )}
                        </>
                      ) : null}
                    </>
                  )}
                </View>
              ))}
            </View>
          );
        })}

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            width: "100%"
          }}
        >
          {["features", "free", "essential", "pro", "believer"].map(
            (plan, index) => (
              <View
                key={plan + "btn"}
                style={{
                  width: index === 0 ? FEATURE_COLUMN_WIDTH : PLAN_COLUMN_WIDTH,
                  paddingHorizontal: Spacing.LEVEL_1
                }}
              >
                {plan !== "free" && plan !== "features" ? (
                  <Button
                    title={strings.select()}
                    type="accent"
                    fontSize={AppFontSize.xs}
                    style={{
                      paddingVertical: Spacing.LEVEL_1,
                      borderRadius: Radius.XS,
                      alignSelf: "flex-start"
                    }}
                    onPress={() => {
                      props.pricingPlans?.selectPlan(plan);
                      props.setStep(Steps.buy);
                    }}
                  />
                ) : null}
              </View>
            )
          )}
        </View>
      </ScrollView>
    );
  }
);
ComparePlans.displayName = "ComparePlans";
