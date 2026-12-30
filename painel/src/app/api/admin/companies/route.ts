import { adminCompanyProvisioningService } from "@/services/admin/admin-company-provisioning.service";
import { continuarProvisionamentoSaude } from "@/services/admin/saude-provisioning-workflow.service";
import { buildAdminCompanyScope } from "@/services/admin/admin-company-scope.service";
import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  adminAuthService,
} from "@/services/admin/admin-auth.service";
import {
  centralizapCompanyProvisioningService,
} from "@/services/admin/centralizap-company-provisioning.service";

import {
  resolveAdminEnvironment,
} from "@/services/admin/admin-environment.service";

import {
  selectProvisioningTarget,
} from "@/services/admin/admin-provisioning-selector.service";
import {
  prisma,
} from "@/lib/prisma";
import {
  accessTokenService,
} from "@/services/auth/access-token.service";

const FIRST_ACCESS_PURPOSE =
  "FIRST_ACCESS";

const FIRST_ACCESS_TTL_MINUTES =
  24 * 60;

function getErrorMessage(
  error: unknown,
) {
  return error instanceof Error
    ? error.message
    : "Erro ao processar a empresa.";
}

export async function GET(
  request: NextRequest,
) {
  if (
    !adminAuthService.isAuthorizedRequest(
      request,
    )
  ) {
    return NextResponse.json(
      {
        error:
          "Acesso administrativo não autorizado.",
      },
      {
        status: 401,
      },
    );
  }

  const scopeEnvironment = resolveAdminEnvironment(
    request.headers.get("host")?.trim().replace(/:443$/, ""),
  );

  if (!scopeEnvironment) {
    return NextResponse.json(
      { error: "Ambiente nao autorizado." },
      { status: 401 },
    );
  }

  const companyScope = buildAdminCompanyScope(scopeEnvironment);


  try {
    const now =
      new Date();

    const monthStart =
      new Date(
        now.getFullYear(),
        now.getMonth(),
        1,
        0,
        0,
        0,
        0,
      );

    const nextMonthStart =
      new Date(
        now.getFullYear(),
        now.getMonth() + 1,
        1,
        0,
        0,
        0,
        0,
      );

    const [
      companies,
      users,
      receivedThisMonth,
      subscriptionEvents,
      subscriptionPayments,
    ] = await Promise.all([
      prisma.m1MCompany.findMany({
        where: companyScope,
        orderBy: {
          createdAt:
            "asc",
        },
        select: {
          id: true,
          name: true,
          slug: true,
          segment: true,
          email: true,
          phone: true,
          active: true,
          subscriptionStatus:
            true,
          trialEndsAt:
            true,
          accessEndsAt:
            true,
          onboardingCompleted:
            true,
          aiEnabled:
            true,
          whatsappInstanceName:
            true,
          createdAt:
            true,
        },
      }),

      prisma.m1MUser.findMany({
        where: { company: companyScope },
        select: {
          id: true,
          companyId:
            true,
          name: true,
          displayName:
            true,
          email: true,
          role: true,
          active: true,
          isPrimary: true,
          passwordHash: true,
        },
      }),

      prisma.m1MSubscriptionPayment.aggregate({
        where: { AND: [{
          paidAt: {
            gte:
              monthStart,
            lt:
              nextMonthStart,
          },
        }, { company: companyScope }] },
        _sum: {
          amountCents:
            true,
        },
      }),

      prisma.m1MSubscriptionEvent.findMany({
        where: { AND: [{
          amountCents: {
            not: null,
          },
        }, { company: companyScope }] },
        orderBy: {
          createdAt:
            "desc",
        },
        select: {
          id: true,
          companyId: true,
          type: true,
          amountCents: true,
          newAccessEndsAt:
            true,
          createdAt:
            true,
          company: {
            select: {
              id: true,
              name: true,
              subscriptionStatus:
                true,
              accessEndsAt:
                true,
            },
          },
          payments: {
            select: {
              amountCents: true,
            },
          },
        },
      }),

      prisma.m1MSubscriptionPayment.findMany({
        where: { company: companyScope },
        orderBy: {
          paidAt:
            "desc",
        },
        select: {
          id: true,
          companyId: true,
          subscriptionEventId:
            true,
          amountCents: true,
          paidAt: true,
          paymentMethod:
            true,
          notes: true,
          createdAt: true,
          company: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      }),
    ]);

    const receivableByCompany =
      new Map<
        string,
        {
          companyId: string;
          companyName: string;
          amountCents: number;
          accessEndsAt: Date | null;
          subscriptionStatus:
            | "TRIAL"
            | "ACTIVE"
            | "SUSPENDED"
            | "EXPIRED";
        }
      >();

    for (
      const event of
      subscriptionEvents
    ) {
      const eventAmount =
        event.amountCents ??
        0;

      const paidAmount =
        event.payments.reduce(
          (
            paymentTotal,
            payment,
          ) =>
            paymentTotal +
            payment.amountCents,
          0,
        );

      const openAmount =
        Math.max(
          0,
          eventAmount -
            paidAmount,
        );

      if (
        openAmount <=
        0
      ) {
        continue;
      }

      const current =
        receivableByCompany.get(
          event.companyId,
        );

      if (current) {
        current.amountCents +=
          openAmount;
      } else {
        receivableByCompany.set(
          event.companyId,
          {
            companyId:
              event.company.id,
            companyName:
              event.company.name,
            amountCents:
              openAmount,
            accessEndsAt:
              event.company
                .accessEndsAt,
            subscriptionStatus:
              event.company
                .subscriptionStatus,
          },
        );
      }
    }

    const receivableDetails =
      Array.from(
        receivableByCompany.values(),
      ).sort(
        (
          a,
          b,
        ) =>
          b.amountCents -
          a.amountCents,
      );

    const receivableCents =
      receivableDetails.reduce(
        (
          total,
          item,
        ) =>
          total +
          item.amountCents,
        0,
      );

    const result =
      companies.map(
        (
          company,
        ) => {
          const companyUsers =
            users.filter(
              (
                user,
              ) =>
                user.companyId ===
                company.id,
            );

          const admin =
            companyUsers.find(
              (
                user,
              ) =>
                user.isPrimary,
            ) ??
            companyUsers.find(
              (
                user,
              ) =>
                user.role ===
                  "ADMIN" &&
                user.active,
            ) ??
            companyUsers.find(
              (
                user,
              ) =>
                user.role ===
                "ADMIN",
            ) ??
            null;

          return {
            ...company,
            usersCount:
              companyUsers.length,
            admin:
              admin
                ? {
                    id:
                      admin.id,
                    name:
                      admin.name,
                    displayName:
                      admin.displayName,
                    email:
                      admin.email,
                    active:
                      admin.active,
                    firstAccessPending:
                      admin.passwordHash ===
                      null,
                  }
                : null,
          };
        },
      );

    const financialHistory = [
      ...subscriptionEvents.map(
        (event) => ({
          id:
            `event-${event.id}`,
          companyId:
            event.companyId,
          companyName:
            event.company.name,
          kind:
            "CHARGE" as const,
          eventType:
            event.type,
          amountCents:
            event.amountCents ?? 0,
          date:
            event.createdAt,
          accessEndsAt:
            event.newAccessEndsAt,
          paymentMethod:
            null,
          notes:
            null,
        }),
      ),
      ...subscriptionPayments.map(
        (payment) => ({
          id:
            `payment-${payment.id}`,
          companyId:
            payment.companyId,
          companyName:
            payment.company.name,
          kind:
            "PAYMENT" as const,
          eventType:
            null,
          amountCents:
            payment.amountCents,
          date:
            payment.paidAt,
          accessEndsAt:
            null,
          paymentMethod:
            payment.paymentMethod,
          notes:
            payment.notes,
        }),
      ),
    ].sort(
      (a, b) =>
        b.date.getTime() -
        a.date.getTime(),
    );

    return NextResponse.json({
      companies:
        result,
      financialSummary: {
        receivedThisMonthCents:
          receivedThisMonth
            ._sum
            .amountCents ??
          0,
        receivableCents,
        receivableDetails,
        financialHistory,
        monthStart,
        nextMonthStart,
      },
    });
  } catch (error) {
    console.error(
      "ERRO ADMIN COMPANIES GET:",
      error,
    );

    return NextResponse.json(
      {
        error:
          getErrorMessage(
            error,
          ),
      },
      {
        status: 500,
      },
    );
  }
}

export async function POST(
  request: NextRequest,
) {
  if (
    !adminAuthService.isAuthorizedRequest(
      request,
    )
  ) {
    return NextResponse.json(
      {
        error:
          "Acesso administrativo não autorizado.",
      },
      {
        status: 401,
      },
    );
  }

  try {
    const body = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return NextResponse.json(
        { error: "Requisicao invalida." },
        { status: 400 },
      );
    }

    const host = request.headers.get("host");

    const environment = resolveAdminEnvironment(
      host?.trim().replace(/:443$/, ""),
    );

    if (!environment) {
      return NextResponse.json(
        { error: "Ambiente nao autorizado." },
        { status: 401 },
      );
    }

    const target = selectProvisioningTarget(
      environment,
      body.productCode,
    );

    if (target === "M1M_SAUDE") {
      const responderSaude = (dados: object, status: number) =>
        NextResponse.json(dados, {
          status,
          headers: { "Cache-Control": "no-store" },
        });

      if (
        environment !== "M1M_CONNECT" ||
        request.headers.get("origin") !==
          "https://painel.m1mconnect.com.br" ||
        request.headers.has("authorization") ||
        request.headers.has("x-m1m-admin-key") ||
        !request.cookies.get("m1m_admin_session")?.value
      ) {
        return responderSaude(
          { error: "REQUISICAO_NAO_AUTORIZADA" },
          403,
        );
      }

      if (
        process.env.M1M_SAUDE_CADASTRO_ENABLED !== "true"
      ) {
        return responderSaude(
          { error: "CADASTRO_SAUDE_DESABILITADO" },
          503,
        );
      }

      if (body.action === "continuar-provisionamento") {
        try {
          const provisioning =
            await continuarProvisionamentoSaude(
              body.companyId,
            );

          return responderSaude({
            success: true,
            firstAccess: null,
            provisioning,
          }, 200);
        } catch {
          return responderSaude(
            { error: "PROVISIONAMENTO_NAO_CONFIRMADO" },
            409,
          );
        }
      }

      if (
        body.action !== undefined ||
        typeof body.companyName !== "string" ||
        typeof body.adminName !== "string" ||
        typeof body.adminEmail !== "string"
      ) {
        return responderSaude(
          { error: "DADOS_INVALIDOS" },
          400,
        );
      }

      const camposOpcionais = [
        "slug", "segment", "companyEmail",
        "companyPhone", "companyCity", "companyState",
        "adminDisplayName", "adminPhone",
      ];

      if (
        camposOpcionais.some((campo) =>
          body[campo] != null &&
          typeof body[campo] !== "string"
        )
      ) {
        return responderSaude(
          { error: "DADOS_INVALIDOS" },
          400,
        );
      }

      try {
        const result =
          await adminCompanyProvisioningService.provisionCompany({
            companyName: body.companyName,
            productCode: "SAUDE",
            slug: body.slug ?? undefined,
            segment: body.segment,
            companyEmail: body.companyEmail,
            companyPhone: body.companyPhone,
            companyCity: body.companyCity,
            companyState: body.companyState,
            adminName: body.adminName,
            adminDisplayName: body.adminDisplayName,
            adminEmail: body.adminEmail,
            adminPhone: body.adminPhone,
          });

        return responderSaude({
          success: true,
          company: result.company,
          admin: result.admin,
          firstAccess: null,
          provisioning: result.provisioning,
        }, 201);
      } catch {
        return responderSaude(
          { error: "CADASTRO_SAUDE_NAO_CONFIRMADO" },
          409,
        );
      }
    }


    const result =
      await centralizapCompanyProvisioningService.provisionCompany({
        companyName:
          body.companyName,
        slug:
          body.slug,
        segment:
          body.segment,
        companyEmail:
          body.companyEmail,
        companyPhone:
          body.companyPhone,
        companyCity:
          body.companyCity,
        companyState:
          body.companyState,
        adminName:
          body.adminName,
        adminDisplayName:
          body.adminDisplayName,
        adminEmail:
          body.adminEmail,
        adminPhone:
          body.adminPhone
      });

    return NextResponse.json(
      {
        success: true,
        company:
          result.company,
        admin:
          result.admin,
        firstAccess: result.firstAccess,
      },
      {
        status: 201,
      },
    );
  } catch (error) {
    console.error(
      "ERRO ADMIN COMPANY POST:",
      error,
    );

    const message =
      getErrorMessage(
        error,
      );

    const conflict =
      message.includes(
        "Já existe",
      );

    return NextResponse.json(
      {
        error:
          message,
      },
      {
        status:
          conflict
            ? 409
            : 400,
      },
    );
  }
}

export async function PATCH(
  request: NextRequest,
) {
  if (
    !adminAuthService.isAuthorizedRequest(
      request,
    )
  ) {
    return NextResponse.json(
      {
        error:
          "Acesso administrativo não autorizado.",
      },
      {
        status: 401,
      },
    );
  }

  const scopeEnvironment = resolveAdminEnvironment(
    request.headers.get("host")?.trim().replace(/:443$/, ""),
  );

  if (!scopeEnvironment) {
    return NextResponse.json(
      { error: "Ambiente nao autorizado." },
      { status: 401 },
    );
  }

  if (scopeEnvironment === "M1M_CONNECT") {
    return NextResponse.json(
      { error: "Primeiro acesso Saude depende da conclusao da implantacao operacional." },
      { status: 409 },
    );
  }

  const companyScope = buildAdminCompanyScope(scopeEnvironment);


  try {
    const body =
      await request.json();

    const companyId =
      typeof body.companyId === "string"
        ? body.companyId.trim()
        : "";

    const action =
      typeof body.action === "string"
        ? body.action.trim()
        : "";

    if (!companyId) {
      throw new Error(
        "Empresa não informada.",
      );
    }

    if (
      action !==
      "REGENERATE_FIRST_ACCESS"
    ) {
      throw new Error(
        "Ação administrativa inválida.",
      );
    }

    const company =
      await prisma.m1MCompany.findFirst({
        where: { AND: [{
          id: companyId,
        }, companyScope] },
        select: {
          id: true,
        },
      });

    if (!company) {
      return NextResponse.json(
        {
          error:
            "Empresa não encontrada.",
        },
        {
          status: 404,
        },
      );
    }

    const companyUsers =
      await prisma.m1MUser.findMany({
        where: {
          companyId,
        },
        select: {
          id: true,
          role: true,
          active: true,
          isPrimary: true,
          passwordHash: true,
        },
      });

    const admin =
      companyUsers.find(
        (user) =>
          user.isPrimary,
      ) ??
      companyUsers.find(
        (user) =>
          user.role === "ADMIN" &&
          user.active,
      ) ??
      companyUsers.find(
        (user) =>
          user.role === "ADMIN",
      ) ??
      null;

    if (!admin) {
      return NextResponse.json(
        {
          error:
            "Administrador da empresa não encontrado.",
        },
        {
          status: 404,
        },
      );
    }

    if (admin.passwordHash) {
      return NextResponse.json(
        {
          error:
            "O administrador já concluiu o primeiro acesso.",
        },
        {
          status: 409,
        },
      );
    }

    const firstAccess =
      await accessTokenService.createToken(
        admin.id,
        FIRST_ACCESS_PURPOSE,
        FIRST_ACCESS_TTL_MINUTES,
      );

    return NextResponse.json({
      success: true,
      firstAccess,
    });
  } catch (error) {
    console.error(
      "ERRO ADMIN COMPANY FIRST ACCESS PATCH:",
      error,
    );

    return NextResponse.json(
      {
        error:
          getErrorMessage(
            error,
          ),
      },
      {
        status: 400,
      },
    );
  }
}

