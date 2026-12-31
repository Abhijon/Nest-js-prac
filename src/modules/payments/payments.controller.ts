import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import type { AuthenticatedRequest } from '../../common/interfaces/authenticated-request.interface.js';
import { OrderIdPipe } from '../../common/pipes/order-id.pipe.js';
import { RolesGuard } from '../../common/guards/roles.guard.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { Role } from '../../common/enums/role.enum.js';

import { PaymentsService } from './payments.service.js';
import { VerifyPaymentDto } from './dto/verify-payment.dto.js';

@ApiTags('Payments')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  description: 'Missing, invalid or expired JWT token.',
})
@ApiForbiddenResponse({ description: 'Only customers can make payments.' })
@Controller('payments')
@UseGuards(RolesGuard)
@Roles(Role.CUSTOMER)
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  // START PAYMENT
  @Post('orders/:orderId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Start payment for my order',
    description:
      'Returns the details needed to open the Razorpay sheet. Calling it again returns the same Razorpay order.',
  })
  @ApiParam({
    name: 'orderId',
    description: 'MongoDB ObjectId of the order.',
    example: '6952a123456789abcdef1234',
  })
  @ApiOkResponse({ description: 'Payment started successfully.' })
  @ApiBadRequestResponse({
    description: 'Invalid order ID, or order is paid, expired or cancelled.',
  })
  @ApiNotFoundResponse({ description: 'Order not found.' })
  @ApiInternalServerErrorResponse({ description: 'Failed to start payment.' })
  create(
    @Param('orderId', OrderIdPipe) orderId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.paymentsService.create(req.user.sub, orderId);
  }

  // VERIFY PAYMENT
  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify payment',
    description: 'Send the three values returned by the Razorpay sheet.',
  })
  @ApiOkResponse({ description: 'Payment status retrieved successfully.' })
  @ApiBadRequestResponse({ description: 'Invalid payment signature.' })
  @ApiNotFoundResponse({ description: 'Payment not found.' })
  @ApiInternalServerErrorResponse({ description: 'Failed to verify payment.' })
  verify(
    @Body() verifyPaymentDto: VerifyPaymentDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.paymentsService.verify(req.user.sub, verifyPaymentDto);
  }
}
